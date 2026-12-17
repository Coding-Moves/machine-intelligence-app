import type { StorySection } from "@/lib/supabase/types";
import type { MagazineTemplate } from "@/lib/magazine/template";

export type LayoutItem = {
  storyId: string;
  section: StorySection;
  order: number;
  presentation: "feature" | "standard" | "brief";
};

export type LayoutStory = {
  id: string;
  headline: string;
  section: StorySection;
  finalScore: number;
};

export const MAX_ISSUE_STORIES = 24;
export const MAX_PLANNER_CANDIDATES_PER_SECTION = 12;

export function sectionLayoutChanged(
  previous: MagazineTemplate["sections"],
  next: MagazineTemplate["sections"],
) {
  return (
    previous.length !== next.length ||
    next.some((section, index) => {
      const prior = previous[index];
      return (
        !prior ||
        section.id !== prior.id ||
        section.label !== prior.label ||
        section.slots !== prior.slots
      );
    })
  );
}

export function sortPlanItems<
  T extends { section: StorySection; order: number },
>(items: T[], sections: MagazineTemplate["sections"]) {
  const sectionOrder = new Map(
    sections.map((section, index) => [section.id, index]),
  );
  return items
    .slice()
    .sort(
      (left, right) =>
        (sectionOrder.get(left.section) ?? 0) -
          (sectionOrder.get(right.section) ?? 0) || left.order - right.order,
    );
}

export function createFallbackLayout(
  stories: LayoutStory[],
  sections: MagazineTemplate["sections"],
): LayoutItem[] {
  const sectionById = new Map(sections.map((section) => [section.id, section]));
  const bySection = sections.map((section) =>
    stories
      .filter((story) => story.section === section.id)
      .sort(
        (left, right) =>
          right.finalScore - left.finalScore ||
          left.headline.localeCompare(right.headline),
      ),
  );
  const sorted: LayoutStory[] = [];
  for (let offset = 0; sorted.length < MAX_ISSUE_STORIES; offset += 1) {
    let added = false;
    for (const sectionStories of bySection) {
      const story = sectionStories[offset];
      if (!story) continue;
      sorted.push(story);
      added = true;
      if (sorted.length === MAX_ISSUE_STORIES) break;
    }
    if (!added) break;
  }
  const sectionOrders = new Map<StorySection, number>();
  return sorted.map((story) => {
    const order = (sectionOrders.get(story.section) ?? 0) + 1;
    sectionOrders.set(story.section, order);
    const targetSlots = sectionById.get(story.section)?.slots ?? 0;
    return {
      storyId: story.id,
      section: story.section,
      order,
      presentation:
        order > targetSlots
          ? ("brief" as const)
          : order === 1
            ? ("feature" as const)
            : ("standard" as const),
    };
  });
}

export function isValidIssueLayout(
  items: LayoutItem[],
  stories: LayoutStory[],
  sections: MagazineTemplate["sections"],
) {
  const expected = new Map(stories.map((story) => [story.id, story.section]));
  if (items.length > MAX_ISSUE_STORIES) return false;
  if (stories.length > 0 && items.length === 0) return false;
  if (new Set(items.map((item) => item.storyId)).size !== items.length) {
    return false;
  }
  if (!items.every((item) => expected.get(item.storyId) === item.section)) {
    return false;
  }
  const positions = items.map((item) => `${item.section}:${item.order}`);
  if (new Set(positions).size !== items.length) return false;
  return sections.every((section) => {
    const sectionItems = items
      .filter((item) => item.section === section.id)
      .sort((left, right) => left.order - right.order);
    return sectionItems.every(
      (item, index) =>
        item.order === index + 1 &&
        (index < section.slots || item.presentation === "brief"),
    );
  });
}
