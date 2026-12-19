import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import {
  findMatchingPublishedStory,
  fingerprintTitle,
  publishedCoverageDecision,
} from "../lib/ingest/cluster.ts";
import {
  validateFinalPdf,
  MAX_FINAL_PDF_BYTES,
  isApprovedPdfPath,
} from "../lib/magazine/final-pdf.ts";
import { canConfirmPublish } from "../lib/magazine/publish-confirmation.ts";
import { ISSUE_CYCLE_DAYS } from "../lib/magazine/publication-readiness.ts";
import { issueCycleDates } from "../lib/magazine/issue-cycle.ts";

test("the next issue opens at publication and numbers advance after archiving leftovers", async () => {
  const sql = await readFile(
    new URL(
      "../supabase/migrations/202612190001_fortnightly_publish_cycle.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.ok(sql.includes(`select ${ISSUE_CYCLE_DAYS}`));
  assert.match(sql, /coalesce\(max\(issue_number\), 0\) \+ 1/);
  assert.match(
    sql,
    /'current-draft', null, 'draft', v_next_number, v_published_at/,
  );
  assert.match(
    sql,
    /v_published_at \+ make_interval\(days => public.issue_cycle_days\(\)\)/,
  );
  assert.match(
    sql,
    /status = 'archived',[\s\S]*Previous issue window closed[\s\S]*status in \('candidate', 'ready', 'approved'\)[\s\S]*first_seen_at < v_published_at/,
  );
  assert.deepEqual(
    issueCycleDates("2026-12-01T00:00:00Z", Date.parse("2026-12-08T00:00:00Z")),
    {
      earliest: "2026-12-15T00:00:00.000Z",
      daysRemaining: 7,
    },
  );
});

test("published events are linked unless the writer identifies a material follow-up", () => {
  const headline = "OpenAI launches new reasoning model for science teams";
  const published = {
    id: "old",
    headline,
    title_fingerprint: fingerprintTitle(headline),
    first_seen_at: "2026-01-01",
    status: "published",
  };
  const match = findMatchingPublishedStory(headline, [published]);
  assert.equal(match?.id, "old");
  assert.equal(
    publishedCoverageDecision(match, {
      isFollowUp: false,
      reason: "Same event",
    }),
    "already-covered",
  );
  assert.equal(
    publishedCoverageDecision(match, {
      isFollowUp: true,
      reason: "New evaluation released",
    }),
    "follow-up",
  );
  assert.equal(publishedCoverageDecision(match, null), "already-covered");
});

test("publication requires the exact confirmation", () => {
  assert.equal(canConfirmPublish("publish", true), false);
  assert.equal(canConfirmPublish("PUBLISH ", true), false);
  assert.equal(canConfirmPublish("PUBLISH", false), false);
  assert.equal(canConfirmPublish("PUBLISH", true), true);
});

test("final PDF validation checks type, bytes and page count", async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  const bytes = await pdf.save();
  assert.equal(
    await validateFinalPdf(new Blob([bytes], { type: "application/pdf" })),
    1,
  );
  await assert.rejects(
    validateFinalPdf(new Blob([bytes], { type: "text/plain" })),
    /Choose a PDF/,
  );
  await assert.rejects(
    validateFinalPdf(
      new Blob([new Uint8Array(MAX_FINAL_PDF_BYTES + 1)], {
        type: "application/pdf",
      }),
    ),
    /25 MB/,
  );
  await assert.rejects(
    validateFinalPdf(new Blob(["invalid"], { type: "application/pdf" })),
    /readable PDF/,
  );
  for (let i = 0; i < 25; i++) pdf.addPage();
  await assert.rejects(
    validateFinalPdf(new Blob([await pdf.save()], { type: "application/pdf" })),
    /1 to 25 pages/,
  );
  const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  assert.equal(
    isApprovedPdfPath(
      id,
      id + "/approved-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.pdf",
    ),
    true,
  );
  assert.equal(isApprovedPdfPath(id, "other/approved-file.pdf"), false);
});
