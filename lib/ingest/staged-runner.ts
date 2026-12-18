import "server-only";

import { runIngest } from "@/lib/ingest/pipeline";
import { INGEST_STAGES } from "@/lib/ingest/stage-budget";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function runStagedIngest() {
  let offset = 0;
  let newArticles = 0;
  let newStories = 0;
  let enrichedStories = 0;
  let generatedImages = 0;
  let duplicateArticles = 0;
  let skippedShortItems = 0;
  let storiesQueuedForEnrichment = 0;
  let sourcesProcessed = 0;
  let ok = true;
  let partial = false;
  let aiWarning: string | null = null;
  const sourceErrors: { source: string; message: string }[] = [];
  const warnings: { source: string; message: string }[] = [];

  for (const stage of INGEST_STAGES) {
    let stalled = 0;
    let attempts = 0;
    while (attempts++ < 1000) {
      let result: Awaited<ReturnType<typeof runIngest>>;
      try {
        result = await runIngest({
          stage,
          offset,
          forceBuild: newArticles + enrichedStories + generatedImages > 0,
          itemLimit:
            stage === "enrich"
              ? 50 - enrichedStories
              : stage === "illustrate"
                ? 2 - generatedImages
                : undefined,
        });
      } catch (error) {
        if (
          error instanceof Error &&
          error.message === "An ingest stage is already running." &&
          stalled++ < 60
        ) {
          await wait(5000);
          continue;
        }
        throw error;
      }
      stalled = 0;
      newArticles += result.newArticles;
      newStories += result.newStories;
      enrichedStories += result.enrichedStories;
      generatedImages += result.generatedImages;
      duplicateArticles += result.duplicateArticles;
      skippedShortItems += result.skippedShortItems;
      storiesQueuedForEnrichment += result.storiesQueuedForEnrichment;
      sourcesProcessed += result.sourcesProcessed;
      sourceErrors.push(...result.sourceErrors);
      warnings.push(...result.warnings);
      aiWarning ||= result.aiWarning;
      if (stage === "build") {
        if (result.remaining && attempts < 3) continue;
        ok = result.ok && !result.remaining;
        break;
      }
      if (!result.remaining) break;
      if (
        (stage === "enrich" && enrichedStories >= 50) ||
        (stage === "illustrate" && generatedImages >= 2)
      ) {
        partial = true;
        warnings.push({
          source: stage,
          message:
            "The per-run AI limit was reached. Remaining work will continue on the next scheduled run.",
        });
        break;
      }
      if (stage === "collect") {
        if (result.nextOffset === offset && result.newArticles === 0) {
          partial = true;
          warnings.push({
            source: "collect",
            message: "Collection paused without progress.",
          });
          break;
        }
        offset = result.nextOffset;
      } else if (stage === "illustrate" && result.generatedImages === 0) {
        partial = true;
        warnings.push({
          source: "illustrate",
          message: "Remaining illustrations will be retried on the next run.",
        });
        break;
      } else if (stage === "enrich" && result.enrichedStories === 0) {
        partial = true;
        warnings.push({
          source: "enrich",
          message: "Pending stories will be retried on the next run.",
        });
        break;
      }
    }
    if (attempts >= 1000) {
      partial = true;
      warnings.push({
        source: stage,
        message: "Stage iteration limit reached.",
      });
    }
  }
  return {
    ok: ok && sourcesProcessed > 0,
    partial: partial || sourceErrors.length > 0,
    sourcesProcessed,
    newArticles,
    newStories,
    enrichedStories,
    generatedImages,
    duplicateArticles,
    skippedShortItems,
    storiesQueuedForEnrichment,
    aiWarning,
    sourceErrors,
    warnings,
  };
}
