import assert from "node:assert/strict";
import test from "node:test";
import {
  createStageBudget,
  parseIngestStage,
  stageLockExpiresBefore,
} from "../lib/ingest/stage-budget.ts";

test("stage budget reserves time to record progress", () => {
  let time = 1000;
  const budget = createStageBudget(time, 60_000, 15_000, () => time);
  assert.equal(budget.canStart(), true);
  time += 45_000;
  assert.equal(budget.canStart(), false);
});

test("only named pipeline stages are accepted", () => {
  assert.equal(parseIngestStage("collect"), "collect");
  assert.equal(parseIngestStage("build"), "build");
  assert.equal(parseIngestStage("unknown"), null);
});

test("stage lock expires after five minutes", () => {
  assert.equal(
    stageLockExpiresBefore(Date.parse("2026-12-18T12:00:00Z")),
    "2026-12-18T11:55:00.000Z",
  );
});
