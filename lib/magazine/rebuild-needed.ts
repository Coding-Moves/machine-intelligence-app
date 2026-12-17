import { createHash } from "node:crypto";
import { MAX_ISSUE_STORIES } from "./layout.ts";

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function getCandidateStoryHash(storyIds: string[]) {
  return createHash("sha256")
    .update([...new Set(storyIds)].sort().join("\n"), "utf8")
    .digest("hex");
}

export function shouldRebuildMagazineDraft(input: {
  layout: unknown;
  eligibleStoryIds: string[];
}) {
  const savedLayout = record(input.layout);
  const savedPlan = record(savedLayout?.plan);
  if (!savedPlan) return true;
  const savedItems = savedPlan?.items;
  if (!Array.isArray(savedItems)) return true;
  if (!["gemini", "fallback"].includes(String(savedPlan.provider))) return true;
  if (savedPlan.warning !== null && typeof savedPlan.warning !== "string") {
    return true;
  }
  if (
    typeof savedPlan.generatedAt !== "string" ||
    !Number.isFinite(Date.parse(savedPlan.generatedAt))
  ) {
    return true;
  }
  if (
    typeof savedPlan.candidateHash !== "string" ||
    !/^[a-f0-9]{64}$/.test(savedPlan.candidateHash)
  ) {
    return true;
  }
  if (
    savedPlan.candidateHash !== getCandidateStoryHash(input.eligibleStoryIds)
  ) {
    return true;
  }

  const plannedIds = savedItems.map((item) => record(item)?.storyId);
  if (plannedIds.some((id) => typeof id !== "string")) return true;
  if (plannedIds.length > MAX_ISSUE_STORIES) return true;

  const planned = new Set(plannedIds as string[]);
  if (planned.size !== plannedIds.length) return true;
  if ([...planned].some((id) => !input.eligibleStoryIds.includes(id))) {
    return true;
  }
  return input.eligibleStoryIds.length > 0 && savedPlan.provider !== "gemini";
}
