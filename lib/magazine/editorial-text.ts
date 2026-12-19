/** Normalize punctuation used in printed editorial copy. */
export function normalizeEditorialText(value: string) {
  return value
    .replace(/(\d)\s*–\s*(?=\d)/g, "$1 to ")
    .replace(/\s+—\s+(?=[A-Z])/g, ". ")
    .replace(/\s*—\s*/g, ", ")
    .replace(/–/g, "-")
    .replace(/[↗↩▸◆]/g, "")
    .replace(/…/g, "...")
    .replace(/,\s*,/g, ",")
    .trim();
}

export function isStatementHeadline(value: string) {
  return !/\?\s*["'”’]*\s*$/.test(value);
}

export function questionHeadlineWarnings(
  stories: { id: string; headline: string }[],
) {
  return stories
    .filter((story) => !isStatementHeadline(story.headline))
    .map(
      (story) =>
        `Story ${story.id} has a question headline: "${story.headline}". Edit it on the desk.`,
    );
}
