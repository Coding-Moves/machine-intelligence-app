import {
  createStageBudget,
  stageLockExpiresBefore,
  type IngestStage,
} from "@/lib/ingest/stage-budget";
import { processQueuedDraftRebuild } from "@/lib/magazine/rebuild-queue";
import "server-only";

import { z } from "zod";
import { fetchArticlePageText, fetchRssDocument } from "@/lib/ingest/fulltext";
import {
  MAX_ARTICLE_TEXT_LENGTH,
  filterArticlesToIssueWindow,
  parseFeed,
  type FeedArticle,
  type IngestSource,
} from "@/lib/ingest/rss";
import {
  findMatchingStory,
  findMatchingPublishedStory,
  publishedCoverageDecision,
  fingerprintTitle,
} from "@/lib/ingest/cluster";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { fetchAllPages } from "@/lib/supabase/batched-query";
import type { Json } from "@/lib/supabase/types";
import {
  classifyPublishedFollowUp,
  enrichPendingStories,
} from "@/lib/ingest/enrich";
import { generateMissingStoryIllustrations } from "@/lib/ingest/illustrations";
import { rebuildMagazineDraft } from "@/lib/magazine/build";
import { MAX_ISSUE_COVERAGE_DAYS } from "@/lib/magazine/publication-readiness";
import { shouldRebuildMagazineDraft } from "@/lib/magazine/rebuild-needed";
import { getShortItemWarnings } from "@/lib/ingest/short-item-warnings";
import {
  countSuccessfulSources,
  summarizeIngestOutcome,
} from "@/lib/ingest/outcome";

const MAX_FULL_TEXT_REQUESTS_PER_SOURCE = 2;
const URL_HASH_LOOKUP_BATCH_SIZE = 50;
const STORY_LOOKBACK_DAYS = 5;

const storedArticleResultSchema = z.object({
  article_id: z.string().uuid(),
  story_id: z.string().uuid().nullable(),
  created: z.boolean(),
  story_created: z.boolean(),
});

type IngestError = { source: string; message: string };

class IngestPersistenceError extends Error {}

function getErrorMessage(error: unknown) {
  const message =
    error instanceof Error ? error.message : "Unexpected ingestion error.";
  return message.replace(/[\r\n]+/g, " ").slice(0, 300);
}

function selectArticleContent(article: FeedArticle, pageText: string) {
  const cleanedPageText = pageText.trim().slice(0, MAX_ARTICLE_TEXT_LENGTH);
  if (cleanedPageText.length > article.rssText.length) {
    return {
      text: cleanedPageText,
      origin: "article_page" as const,
    };
  }

  return {
    text: article.rssText,
    origin:
      article.rssText.length >= 800
        ? ("rss" as const)
        : ("rss_fallback" as const),
  };
}

export async function runIngest(options?: {
  stage: IngestStage;
  offset?: number;
  forceBuild?: boolean;
  itemLimit?: number;
}) {
  const stage = options?.stage;
  const budget = createStageBudget();
  const supabase = createSupabaseAdminClient();
  const startedAt = new Date().toISOString();
  if (stage) {
    const { error } = await supabase
      .from("runs")
      .update({
        finished_at: startedAt,
        ok: false,
        details: { state: "expired" },
      })
      .eq("kind", "ingest_stage")
      .is("finished_at", null)
      .lt("started_at", stageLockExpiresBefore());
    if (error) throw new Error("Could not check the ingest stage lock.");
  }
  const { data: run, error: runInsertError } = await supabase
    .from("runs")
    .insert({
      kind: stage ? "ingest_stage" : "ingest",
      started_at: startedAt,
      details: { pipeline: "rss-v1", stage: stage ?? "all" },
    })
    .select("id")
    .single();

  if (runInsertError || !run) {
    if (runInsertError?.code === "23505")
      throw new Error("An ingest stage is already running.");
    throw new Error("Could not start an ingest run.");
  }

  try {
    const { data: issueEdition, error: draftError } = await supabase
      .from("editions")
      .select("created_at, window_start")
      .eq("status", "draft")
      .maybeSingle();
    if (draftError || !issueEdition) {
      throw new Error("Could not find the current magazine issue window.");
    }
    const issueWindowStart =
      issueEdition.window_start ?? issueEdition.created_at;

    const { data: sources, error: sourcesError } = await supabase
      .from("sources")
      .select("id, name, feed_url, homepage, region, kind, fetch_full_text")
      .eq("active", true)
      .eq("trusted", true)
      .order("name");

    if (sourcesError) throw new Error("Could not load active sources.");

    const storyCutoff = new Date(
      Date.now() - STORY_LOOKBACK_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();
    const { data: recentStories, error: storiesError } = await supabase
      .from("stories")
      .select("id, headline, title_fingerprint, first_seen_at, status")
      .gte("first_seen_at", storyCutoff)
      .in("status", ["candidate", "ready", "approved", "rejected"])
      .order("first_seen_at", { ascending: false })
      .limit(1000);

    if (storiesError) throw new Error("Could not load recent stories.");

    const { data: lastIssues, error: issueHistoryError } = await supabase
      .from("editions")
      .select("id")
      .eq("status", "published")
      .order("issue_number", { ascending: false, nullsFirst: false })
      .limit(2);
    if (issueHistoryError)
      throw new Error("Could not load recent published issues.");
    const publishedIssueIds = (lastIssues ?? []).map((issue) => issue.id);
    const { data: publishedStories, error: publishedError } =
      publishedIssueIds.length
        ? await fetchAllPages((from, to) =>
            supabase
              .from("stories")
              .select("id, headline, title_fingerprint, first_seen_at, status")
              .eq("status", "published")
              .in("edition_id", publishedIssueIds)
              .order("id")
              .range(from, to),
          )
        : { data: [], error: null };
    if (publishedError)
      throw new Error("Could not load recently published stories.");

    const storyCandidates = [...(recentStories ?? [])];
    const sourceErrors: IngestError[] = [];
    const failedSourceIds = new Set<string>();
    const warnings: IngestError[] = [];
    const shortItemsBySource = new Map<string, number>();
    let newArticles = 0;
    let newStories = 0;
    let duplicateArticles = 0;
    let alreadyCovered = 0;
    let skippedShortItems = 0;
    const storiesToEnrich = new Set<string>();
    let issueStoriesChanged = false;

    const offset = Math.max(0, options?.offset ?? 0);
    const sourceList = (sources ?? []) as IngestSource[];
    const sourceBatch =
      stage === "collect"
        ? sourceList.slice(offset, offset + 1)
        : stage
          ? []
          : sourceList;
    let sourceCompleted = false;
    for (const source of sourceBatch) {
      if (!budget.canStart() && stage) break;
      sourceCompleted = true;
      try {
        const xml = await fetchRssDocument(source.feed_url, source);
        const feedArticles = filterArticlesToIssueWindow(
          await parseFeed(xml, source),
          issueWindowStart,
        );
        if (!feedArticles.length) continue;

        const knownHashes = new Set<string>();
        for (
          let offset = 0;
          offset < feedArticles.length;
          offset += URL_HASH_LOOKUP_BATCH_SIZE
        ) {
          const hashBatch = feedArticles
            .slice(offset, offset + URL_HASH_LOOKUP_BATCH_SIZE)
            .map((article) => article.urlHash);
          const { data: existingArticles, error: existingArticlesError } =
            await supabase
              .from("articles")
              .select("url_hash")
              .in("url_hash", hashBatch);

          if (existingArticlesError) {
            throw new IngestPersistenceError(
              "Could not check previously fetched article URLs.",
            );
          }
          for (const article of existingArticles ?? []) {
            knownHashes.add(article.url_hash);
          }
        }
        const newFeedArticles = feedArticles.filter(
          (article) => !knownHashes.has(article.urlHash),
        );
        duplicateArticles += feedArticles.length - newFeedArticles.length;
        let fullTextRequests = 0;

        for (const article of newFeedArticles) {
          if (stage && !budget.canStart()) {
            sourceCompleted = false;
            break;
          }
          let pageText = "";
          let ogImageUrl = article.ogImageUrl;
          if (
            source.fetch_full_text &&
            article.rssText.length < 2_000 &&
            fullTextRequests < MAX_FULL_TEXT_REQUESTS_PER_SOURCE
          ) {
            fullTextRequests += 1;
            try {
              const page = await fetchArticlePageText(article.url, source);
              pageText = page.text;
              ogImageUrl = page.ogImageUrl ?? ogImageUrl;
            } catch (error) {
              warnings.push({
                source: source.name,
                message: `Article text unavailable; RSS content will be used (${getErrorMessage(error)}).`,
              });
            }
          }

          const content = selectArticleContent(article, pageText);
          if (content.text.length < 100) {
            skippedShortItems += 1;
            shortItemsBySource.set(
              source.name,
              (shortItemsBySource.get(source.name) ?? 0) + 1,
            );
            continue;
          }

          const matchingStory = findMatchingStory(
            article.title,
            storyCandidates,
          );
          const publishedMatch = matchingStory
            ? null
            : findMatchingPublishedStory(article.title, publishedStories ?? []);
          let followUp: {
            isFollowUp: boolean;
            reason: string;
            headline: string;
          } | null = null;
          if (publishedMatch) {
            try {
              followUp = await classifyPublishedFollowUp({
                publishedHeadline: publishedMatch.headline,
                articleTitle: article.title,
                articleText: content.text,
              });
            } catch {
              warnings.push({
                source: source.name,
                message:
                  "Could not assess a possible follow-up; linked to the published story.",
              });
            }
          }
          const coverage = publishedCoverageDecision(publishedMatch, followUp);
          const matchingId =
            matchingStory?.id ??
            (coverage === "already-covered"
              ? (publishedMatch?.id ?? null)
              : null);
          const { data, error } = await supabase.rpc("store_ingested_article", {
            p_source_id: source.id,
            p_url: article.url,
            p_url_hash: article.urlHash,
            p_title: article.title,
            p_published_at: article.publishedAt,
            p_content_text: content.text,
            p_content_origin: content.origin,
            p_og_image_url: ogImageUrl,
            p_matching_story_id: matchingId,
            p_title_fingerprint: fingerprintTitle(article.title),
          });

          if (error)
            throw new IngestPersistenceError(
              "Could not save an ingested article.",
            );
          const storedResult = storedArticleResultSchema.safeParse(data);
          if (!storedResult.success) {
            throw new IngestPersistenceError(
              "The database returned an invalid stored article result.",
            );
          }
          const stored = storedResult.data;
          if (!stored.created) {
            duplicateArticles += 1;
            continue;
          }
          if (!stored.story_id) {
            throw new IngestPersistenceError(
              "The database did not return a story ID.",
            );
          }

          newArticles += 1;
          if (publishedMatch && coverage === "already-covered") {
            alreadyCovered += 1;
            console.info("Already covered", {
              storyId: publishedMatch.id,
              articleId: stored.article_id,
            });
            continue;
          }
          if (
            publishedMatch &&
            followUp &&
            coverage === "follow-up" &&
            stored.story_created
          ) {
            const { error: followUpError } = await supabase
              .from("stories")
              .update({
                is_follow_up: true,
                follow_up_reason: followUp.reason,
                follow_up_to: publishedMatch.id,
                headline: followUp.headline,
              })
              .eq("id", stored.story_id);
            if (followUpError)
              throw new IngestPersistenceError(
                "Could not record the follow-up.",
              );
          }
          storiesToEnrich.add(stored.story_id);
          if (
            matchingStory?.status === "approved" ||
            matchingStory?.status === "ready"
          ) {
            issueStoriesChanged = true;
          }
          if (stored.story_created) {
            newStories += 1;
            storyCandidates.push({
              id: stored.story_id,
              headline: article.title,
              title_fingerprint: fingerprintTitle(article.title),
              first_seen_at: new Date().toISOString(),
              status: "candidate",
            });
          }
        }
      } catch (error) {
        if (error instanceof IngestPersistenceError) throw error;
        failedSourceIds.add(source.id);
        sourceErrors.push({
          source: source.name,
          message: getErrorMessage(error),
        });
      }
    }

    warnings.push(...getShortItemWarnings(shortItemsBySource));

    if (!sources?.length) {
      sourceErrors.push({
        source: "configuration",
        message: "No active RSS sources are configured.",
      });
    }

    let enrichedStories = 0;
    let generatedImages = 0;
    let illustrationRemaining = 0;
    let aiWarning: string | null = null;
    if (!stage || stage === "enrich")
      try {
        const enriched = await enrichPendingStories(
          supabase,
          stage ? budget.canStart : undefined,
          options?.itemLimit,
        );
        enrichedStories = enriched.enrichedStories;
        if (enrichedStories > 0) issueStoriesChanged = true;
        aiWarning = enriched.aiWarning;
        if (aiWarning)
          warnings.push({ source: "AI story writer", message: aiWarning });
      } catch (error) {
        aiWarning = getErrorMessage(error);
        warnings.push({ source: "AI story writer", message: aiWarning });
      }

    if (!stage || stage === "illustrate")
      try {
        const illustrations = await generateMissingStoryIllustrations(
          supabase,
          stage ? budget.canStart : undefined,
          options?.itemLimit,
        );
        generatedImages = illustrations.generatedImages;
        illustrationRemaining = illustrations.remaining;
        if (generatedImages > 0) issueStoriesChanged = true;
        if (illustrations.imageWarning) {
          warnings.push({
            source: "AI illustrations",
            message: illustrations.imageWarning,
          });
        }
      } catch (error) {
        warnings.push({
          source: "AI illustrations",
          message: getErrorMessage(error),
        });
      }

    let draft: Awaited<ReturnType<typeof rebuildMagazineDraft>> | null = null;
    let draftNeedsRebuild = issueStoriesChanged;
    if (!draftNeedsRebuild) {
      const { data: currentDraft, error: draftError } = await supabase
        .from("editions")
        .select("id, tex_path, tex_hash, window_start, created_at, layout")
        .eq("status", "draft")
        .maybeSingle();
      if (draftError) {
        warnings.push({
          source: "Magazine builder",
          message:
            "Could not check whether the current draft needs an initial build.",
        });
        draftNeedsRebuild = true;
      } else if (!currentDraft?.tex_path || !currentDraft.tex_hash) {
        draftNeedsRebuild = true;
      } else {
        const rollingCutoff = new Date(
          Math.max(
            Date.parse(currentDraft.window_start ?? currentDraft.created_at),
            Date.now() - MAX_ISSUE_COVERAGE_DAYS * 24 * 60 * 60 * 1000,
          ),
        ).toISOString();
        const { data: eligibleStories, error: eligibleError } =
          await fetchAllPages((from, to) =>
            supabase
              .from("stories")
              .select("id, summary, section")
              .in("status", ["ready", "approved"])
              .eq("is_ai_related", true)
              .gte("first_seen_at", rollingCutoff)
              .order("id", { ascending: true })
              .range(from, to),
          );
        if (eligibleError) {
          warnings.push({
            source: "Magazine builder",
            message:
              "Could not compare the current magazine layout with eligible stories.",
          });
          draftNeedsRebuild = true;
        } else {
          draftNeedsRebuild = shouldRebuildMagazineDraft({
            layout: currentDraft.layout,
            eligibleStoryIds: (eligibleStories ?? [])
              .filter((story) => story.section && story.summary?.trim())
              .map((story) => story.id),
          });
        }
      }
    }
    if (options?.forceBuild && stage === "build") draftNeedsRebuild = true;
    const buildDeferred =
      stage === "build" && draftNeedsRebuild && !budget.canStart();
    if (draftNeedsRebuild && (!stage || stage === "build") && !buildDeferred) {
      try {
        draft = await rebuildMagazineDraft();
      } catch (error) {
        warnings.push({
          source: "Magazine builder",
          message: getErrorMessage(error),
        });
      }
    }

    // Recover requests if the web process stopped after accepting them.
    if (!stage || stage === "build")
      try {
        await processQueuedDraftRebuild(false);
      } catch (error) {
        warnings.push({
          source: "Draft rebuild queue",
          message: getErrorMessage(error),
        });
      }

    let remaining = 0;
    let nextOffset = offset;
    if (stage === "collect") {
      nextOffset = offset + (sourceCompleted ? 1 : 0);
      remaining = Math.max(0, sourceList.length - nextOffset);
    } else if (stage === "enrich") {
      const { count, error } = await supabase
        .from("stories")
        .select("id", { count: "exact", head: true })
        .eq("status", "candidate")
        .eq("needs_reprocess", true);
      if (error) throw new Error("Could not count pending stories.");
      remaining = count ?? 0;
    } else if (stage === "illustrate") {
      remaining = illustrationRemaining;
    } else if (stage === "build") {
      remaining = buildDeferred ? 1 : 0;
    }
    const sourcesProcessed = countSuccessfulSources(
      sourceBatch,
      failedSourceIds,
    );
    const outcome = summarizeIngestOutcome({
      sourcesProcessed,
      sourceErrorCount: sourceErrors.length,
      draftNeedsRebuild,
      draftBuilt: draft !== null,
    });
    const result = {
      ...outcome,
      ...(stage && stage !== "collect"
        ? {
            ok: stage !== "build" || !draftNeedsRebuild || draft !== null,
            partial: false,
          }
        : {}),
      stage: stage ?? "all",
      remaining,
      nextOffset,
      runId: run.id,
      sourcesProcessed,
      scannedTrustedSourceIds: (sources ?? [])
        .map((source) => source.id)
        .sort(),
      newArticles,
      newStories,
      enrichedStories,
      generatedImages,
      duplicateArticles,
      alreadyCovered,
      skippedShortItems,
      storiesQueuedForEnrichment: storiesToEnrich.size,
      aiWarning,
      draft,
      sourceErrors,
      warnings,
    };
    const { error: updateError } = await supabase
      .from("runs")
      .update({
        finished_at: new Date().toISOString(),
        ok: result.ok,
        details: result as unknown as Json,
        new_articles: newArticles,
        new_stories: newStories,
        errors: sourceErrors as unknown as Json,
      })
      .eq("id", run.id);

    if (updateError) throw new Error("Could not finish the ingest run.");
    return result;
  } catch (error) {
    await supabase
      .from("runs")
      .update({
        finished_at: new Date().toISOString(),
        ok: false,
        details: {
          pipeline: "rss-v1",
          fatalError: getErrorMessage(error),
        },
        errors: [
          { source: "ingest", message: getErrorMessage(error) },
        ] as unknown as Json,
      })
      .eq("id", run.id);
    throw error;
  }
}
