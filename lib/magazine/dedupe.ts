import { sameNamedEvent } from "../ingest/cluster.ts";

type Story = {
  id: string;
  headline: string;
  finalScore: number;
  firstSeenAt?: string | null;
  imagePath?: string;
  imageCredit?: string;
  sources: { name: string; url: string; publishedAt: string | null }[];
};

/** Collapse closely related coverage while retaining every distinct source link. */
export function collapseDuplicateStories<T extends Story>(stories: T[]): T[] {
  const result: T[] = [];
  const ordered = [...stories].sort(
    (a, b) => b.finalScore - a.finalScore || a.id.localeCompare(b.id),
  );
  for (const story of ordered) {
    const existing = result.find((candidate) => {
      const a = Date.parse(candidate.firstSeenAt || "");
      const b = Date.parse(story.firstSeenAt || "");
      return (
        Number.isFinite(a) &&
        Number.isFinite(b) &&
        Math.abs(a - b) <= 5 * 86400000 &&
        sameNamedEvent(candidate.headline, story.headline)
      );
    });
    if (!existing) {
      result.push({ ...story, sources: [...story.sources] });
      continue;
    }
    const urls = new Set(existing.sources.map((source) => source.url));
    for (const source of story.sources) {
      if (!urls.has(source.url)) {
        existing.sources.push(source);
        urls.add(source.url);
      }
    }
    if (!existing.imagePath && story.imagePath) {
      existing.imagePath = story.imagePath;
      existing.imageCredit = story.imageCredit;
    }
  }
  return result;
}
