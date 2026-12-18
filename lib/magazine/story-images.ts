import { magazineImageFileName } from "./image-file.ts";

type StoryImage = {
  id: string;
  story_id: string | null;
  storage_path: string;
  credit: string;
  license: string;
};

/** Select one approved image per story, favoring credited source photography. */
export function selectStoryImages<T extends StoryImage>(images: T[]): T[] {
  const ordered = [...images].sort((a, b) => {
    const priority = (image: T) =>
      image.license === "source_courtesy" ? 0 : 1;
    return priority(a) - priority(b) || a.id.localeCompare(b.id);
  });
  const selected = new Map<string, T>();
  for (const image of ordered) {
    if (image.license !== "source_courtesy" && image.license !== "own")
      continue;
    if (
      !image.story_id ||
      !magazineImageFileName(image.story_id, image.storage_path)
    )
      continue;
    if (!selected.has(image.story_id)) selected.set(image.story_id, image);
  }
  return [...selected.values()];
}
