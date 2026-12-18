import assert from "node:assert/strict";
import test from "node:test";
import { selectStoryImages } from "../lib/magazine/story-images.ts";

test("an approved courtesy photo takes precedence and retains its credit", () => {
  const story = "00000000-0000-4000-8000-000000000001";
  const images = [
    {
      id: "a",
      story_id: story,
      storage_path: "ai.jpg",
      credit: "Illustration: AI-generated",
      license: "own",
    },
    {
      id: "b",
      story_id: story,
      storage_path: "photo.png",
      credit: "Photo courtesy: Example Research",
      license: "source_courtesy",
    },
    {
      id: "c",
      story_id: story,
      storage_path: "unreviewed.jpg",
      credit: "Unreviewed",
      license: "source_og_needs_review",
    },
  ];
  assert.deepEqual(selectStoryImages(images), [images[1]]);
});

test("unreviewed images do not replace illustrations", () => {
  const story = "00000000-0000-4000-8000-000000000001";
  const image = {
    id: "a",
    story_id: story,
    storage_path: "ai.jpg",
    credit: "AI",
    license: "own",
  };
  assert.deepEqual(
    selectStoryImages([
      image,
      { ...image, id: "b", license: "source_og_needs_review" },
    ]),
    [image],
  );
});
