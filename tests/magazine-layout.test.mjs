import assert from "node:assert/strict";
import test from "node:test";
import {
  createFallbackLayout,
  isValidIssueLayout,
  sectionLayoutChanged,
  sortPlanItems,
} from "../lib/magazine/layout.ts";

const sections = [
  { id: "pakistan", label: "Pakistan", slots: 1 },
  { id: "global", label: "Global", slots: 0 },
  { id: "research", label: "Research", slots: 2 },
  { id: "industry", label: "Industry", slots: 1 },
];

const stories = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    headline: "Lower score",
    section: "pakistan",
    finalScore: 5,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    headline: "Higher score",
    section: "pakistan",
    finalScore: 9,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    headline: "Global story",
    section: "global",
    finalScore: 7,
  },
];

test("fallback lays out a compact balanced selection and briefs overflow", () => {
  const items = createFallbackLayout(stories, sections);

  assert.equal(items.length, stories.length);
  assert.deepEqual(
    items
      .filter((item) => item.section === "pakistan")
      .map((item) => item.presentation),
    ["feature", "brief"],
  );
  assert.equal(
    items.find((item) => item.section === "global").presentation,
    "brief",
  );
  assert.equal(isValidIssueLayout(items, stories, sections), true);
});

test("layout validation allows a valid subset and rejects out-of-pool stories or bad placement", () => {
  const fallback = createFallbackLayout(stories, sections);

  assert.equal(
    isValidIssueLayout(
      [
        {
          storyId: stories[0].id,
          section: "pakistan",
          order: 1,
          presentation: "feature",
        },
      ],
      stories,
      sections,
    ),
    true,
  );
  assert.equal(
    isValidIssueLayout(
      [
        {
          storyId: "44444444-4444-4444-8444-444444444444",
          section: "pakistan",
          order: 1,
          presentation: "feature",
        },
      ],
      stories,
      sections,
    ),
    false,
  );
  assert.equal(
    isValidIssueLayout(
      fallback.map((item) =>
        item.storyId === stories[0].id ? { ...item, section: "global" } : item,
      ),
      stories,
      sections,
    ),
    false,
  );
  assert.equal(
    isValidIssueLayout(
      fallback.map((item) =>
        item.order === 2 ? { ...item, presentation: "standard" } : item,
      ),
      stories,
      sections,
    ),
    false,
  );
});

test("fallback never selects more than the issue story cap", () => {
  const largePool = Array.from({ length: 120 }, (_, index) => ({
    id: `${String(index + 1).padStart(8, "0")}-1111-4111-8111-111111111111`,
    headline: `Story ${index + 1}`,
    section: sections[index % sections.length].id,
    finalScore: 120 - index,
  }));
  const fallback = createFallbackLayout(largePool, sections);

  assert.equal(fallback.length, 24);
  assert.deepEqual(
    sections.map(
      (section) =>
        fallback.filter((item) => item.section === section.id).length,
    ),
    [6, 6, 6, 6],
  );
});

test("plan ordering follows magazine section order, then story order", () => {
  const ordered = sortPlanItems(
    [
      { storyId: "industry", section: "industry", order: 1 },
      { storyId: "global", section: "global", order: 1 },
      { storyId: "pakistan-2", section: "pakistan", order: 2 },
      { storyId: "pakistan-1", section: "pakistan", order: 1 },
    ],
    sections,
  );
  assert.deepEqual(
    ordered.map((item) => item.storyId),
    ["pakistan-1", "pakistan-2", "global", "industry"],
  );
});

test("section labels or target changes trigger a fresh plan", () => {
  assert.equal(sectionLayoutChanged(sections, sections), false);
  assert.equal(
    sectionLayoutChanged(sections, [
      { ...sections[0], slots: 2 },
      ...sections.slice(1),
    ]),
    true,
  );
  assert.equal(
    sectionLayoutChanged(sections, [
      { ...sections[0], label: "Pakistan & region" },
      ...sections.slice(1),
    ]),
    true,
  );
});
