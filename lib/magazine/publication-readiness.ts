import { isApprovedPdfPath } from "./final-pdf.ts";
import { MAX_ISSUE_STORIES } from "./layout.ts";

export const ISSUE_CYCLE_DAYS = 14;
export const MINIMUM_ISSUE_AGE_DAYS = ISSUE_CYCLE_DAYS;
export const MAX_ISSUE_COVERAGE_DAYS = 30;
export const MAX_PUBLISHED_ISSUE_PAGES = 25;
const DAY_MS = 24 * 60 * 60 * 1000;

export type StoryReview = {
  id: string;
  status: string;
  is_ai_related: boolean | null;
  verification: { [key: string]: unknown } | null;
  hasTrustedSource: boolean;
};

export type PublishReadiness = {
  canPublish: boolean;
  canPublishWithUpload: boolean;
  daysRemaining: number;
  storyCount: number;
  pdfPageCount: number | null;
  pageLimit: number;
  blockers: string[];
};

export function evaluatePublishReadiness(input: {
  editionId: string;
  editionTitle?: string | null;
  finalPdfSource?: "generated" | "uploaded" | null;
  createdAt: string;
  windowStart?: string | null;
  publishNotBefore?: string | null;
  pdfPath: string | null;
  texHash: string | null;
  pdfTexHash: string | null;
  pdfPageCount: number | null;
  editorNote: string | null;
  editorNoteApproved: boolean;
  planUsesGemini: boolean;
  storyIds: string[];
  eligibleStoryIds: string[];
  stories: StoryReview[];
  pendingAiReviews: number;
  fullSourcePassComplete: boolean;
  now?: number;
}): PublishReadiness {
  const now = input.now ?? Date.now();
  const cycleStart = Date.parse(input.windowStart ?? input.createdAt);
  const publicationTime = Math.max(
    cycleStart + MINIMUM_ISSUE_AGE_DAYS * DAY_MS,
    input.publishNotBefore ? Date.parse(input.publishNotBefore) : 0,
  );
  const daysRemaining = Number.isFinite(publicationTime)
    ? Math.max(0, Math.ceil((publicationTime - now) / DAY_MS))
    : MINIMUM_ISSUE_AGE_DAYS;
  const blockers: string[] = [];
  const selectedIds = new Set(input.storyIds);
  const eligibleIds = new Set(input.eligibleStoryIds);

  if ("editionTitle" in input && !input.editionTitle?.trim()) {
    blockers.push("Set the issue title in the template.");
  }
  if (daysRemaining > 0) {
    blockers.push(
      `Wait ${daysRemaining} more day${daysRemaining === 1 ? "" : "s"}. Each issue covers a fortnight.`,
    );
  }
  if (input.pendingAiReviews > 0) {
    blockers.push(
      `Gemini still needs to check ${input.pendingAiReviews} ${input.pendingAiReviews === 1 ? "story" : "stories"}.`,
    );
  }
  if (!input.fullSourcePassComplete) {
    blockers.push(
      "Wait for one successful scheduled pass across every trusted source in this issue cycle.",
    );
  }
  if (!input.planUsesGemini) {
    blockers.push(
      "Gemini must produce a valid curated magazine layout before publishing.",
    );
  }
  if (!input.storyIds.length) {
    blockers.push(
      "Wait for at least one in-scope story to pass the automatic checks.",
    );
  }
  if (selectedIds.size > MAX_ISSUE_STORIES) {
    blockers.push(
      `The magazine plan has more than ${MAX_ISSUE_STORIES} stories; rebuild it with a shorter curated selection.`,
    );
  }
  if (selectedIds.size !== input.storyIds.length) {
    blockers.push("Rebuild the issue; its plan contains duplicate stories.");
  }
  if (
    input.stories.length !== selectedIds.size ||
    input.stories.some((story) => !selectedIds.has(story.id))
  ) {
    blockers.push(
      "Rebuild the issue; its story plan no longer matches the database.",
    );
  }
  if ([...selectedIds].some((id) => !eligibleIds.has(id))) {
    blockers.push("Rebuild the issue; its plan contains an ineligible story.");
  }
  if (
    input.stories.some(
      (story) =>
        !["ready", "approved"].includes(story.status) ||
        story.is_ai_related !== true,
    )
  ) {
    blockers.push(
      "Every story in the issue must pass the automatic scope and evidence checks.",
    );
  }
  if (input.stories.some((story) => !story.hasTrustedSource)) {
    blockers.push("Every issue story needs at least one trusted source.");
  }
  if (input.stories.some((story) => story.verification?.failed !== false)) {
    blockers.push(
      "Complete the numeric claim check against trusted source text for every selected story.",
    );
  }
  if (!input.editorNote?.trim() || !input.editorNoteApproved) {
    blockers.push("Read and approve the editor’s note.");
  }
  const canPublishWithUpload = blockers.length === 0;
  const uploaded = input.finalPdfSource === "uploaded";
  const hasCurrentPdf = uploaded
    ? Boolean(
        input.pdfPath && isApprovedPdfPath(input.editionId, input.pdfPath),
      )
    : Boolean(
        input.pdfPath &&
        input.texHash &&
        input.pdfTexHash === input.texHash &&
        input.pdfPath === `${input.editionId}/${input.texHash}.pdf`,
      );
  const pdfPageCount =
    hasCurrentPdf &&
    typeof input.pdfPageCount === "number" &&
    Number.isSafeInteger(input.pdfPageCount) &&
    input.pdfPageCount > 0
      ? input.pdfPageCount
      : null;

  if (!hasCurrentPdf) {
    blockers.push(
      "Compile the latest draft PDF to verify its page count before publishing.",
    );
  } else if (pdfPageCount === null) {
    blockers.push(
      "Rebuild the latest PDF so its page count can be checked against the 25-page limit.",
    );
  } else if (pdfPageCount > MAX_PUBLISHED_ISSUE_PAGES) {
    blockers.push(
      `The current PDF has ${pdfPageCount} pages; a published issue can have at most ${MAX_PUBLISHED_ISSUE_PAGES}. Reject stories that do not fit, rebuild the magazine, and compile it again.`,
    );
  }

  return {
    canPublish: blockers.length === 0,
    canPublishWithUpload,
    daysRemaining,
    storyCount: selectedIds.size,
    pdfPageCount,
    pageLimit: MAX_PUBLISHED_ISSUE_PAGES,
    blockers,
  };
}
