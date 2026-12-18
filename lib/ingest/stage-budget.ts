export const INGEST_STAGES = [
  "collect",
  "enrich",
  "illustrate",
  "build",
] as const;
export type IngestStage = (typeof INGEST_STAGES)[number];

export function parseIngestStage(value: string | null): IngestStage | null {
  return INGEST_STAGES.find((stage) => stage === value) ?? null;
}

// Leave time to persist progress before a 60-second request ends.
export function createStageBudget(
  startedAt = Date.now(),
  durationMs = 60_000,
  reserveMs = 15_000,
  now: () => number = Date.now,
) {
  const deadline = startedAt + Math.max(0, durationMs - reserveMs);
  return { canStart: () => now() < deadline, deadline };
}

export function stageLockExpiresBefore(nowMs = Date.now()) {
  return new Date(nowMs - 5 * 60_000).toISOString();
}
