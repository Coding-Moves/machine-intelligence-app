// Bound each worker invocation while allowing edits made during a rebuild
// to be picked up as a follow-up after the current run finishes.
export async function drainDraftRebuildQueue(
  processNext: () => Promise<boolean>,
) {
  for (let count = 0; count < 3; count++) {
    if (!(await processNext())) return;
  }
}
