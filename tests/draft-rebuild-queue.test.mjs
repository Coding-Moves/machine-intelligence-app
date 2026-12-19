import assert from "node:assert/strict";
import test from "node:test";
import { drainDraftRebuildQueue } from "../lib/magazine/drain-rebuild-queue.ts";

test("an edit queued during a running rebuild gets a follow-up", async () => {
  let queued = 1;
  let revision = 1;
  const rendered = [];
  await drainDraftRebuildQueue(async () => {
    if (!queued) return false;
    queued--;
    rendered.push(revision);
    if (rendered.length === 1) {
      // The first run has read its snapshot when a new edit is queued.
      revision++;
      queued++;
    }
    return true;
  });
  assert.deepEqual(rendered, [1, 2]);
});

test("a worker processes at most three rebuilds per invocation", async () => {
  let runs = 0;
  await drainDraftRebuildQueue(async () => {
    runs++;
    return true;
  });
  assert.equal(runs, 3);
});
