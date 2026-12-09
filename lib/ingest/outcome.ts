export function countSuccessfulSources(
  sources: readonly { id: string }[] | null | undefined,
  failedSourceIds: ReadonlySet<string>,
) {
  return (sources ?? []).filter((source) => !failedSourceIds.has(source.id))
    .length;
}

export function summarizeIngestOutcome(input: {
  sourcesProcessed: number;
  sourceErrorCount: number;
  draftNeedsRebuild: boolean;
  draftBuilt: boolean;
}) {
  const ok =
    input.sourcesProcessed > 0 &&
    (!input.draftNeedsRebuild || input.draftBuilt);

  return {
    ok,
    partial: ok && input.sourceErrorCount > 0,
  };
}
