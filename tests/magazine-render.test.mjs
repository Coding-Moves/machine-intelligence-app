import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import test from "node:test";
import { escapeTex } from "../lib/magazine/escape.ts";
import { renderMagazineTex } from "../lib/magazine/render.ts";
import {
  normalizeEditorialText,
  isStatementHeadline,
  questionHeadlineWarnings,
} from "../lib/magazine/editorial-text.ts";
import { sameNamedEvent } from "../lib/ingest/cluster.ts";
import { collapseDuplicateStories } from "../lib/magazine/dedupe.ts";
import { pagination } from "../lib/pagination.ts";

const sections = [
  { id: "pakistan", label: "Pakistan", slots: 3 },
  { id: "global", label: "Global", slots: 4 },
  { id: "research", label: "Research", slots: 3 },
  { id: "industry", label: "Industry", slots: 4 },
];
const template = {
  publicationName: "Machine Intelligence",
  coverSubtitle: "AI and computing",
  coverTagline: "Research and reporting",
  backCoverNote: "A student publication.",
  supervisorName: "Dr. Example",
  supervisorTitle: "Head of Department",
  editors: ["Student Editor"],
  editorNoteTitle: "",
  editorNoteSubtitle: "",
  theme: "classic",
  sections,
};

const headlines = [
  "University team tests Urdu speech recognition in classrooms",
  "Researchers compare smaller language models for public services",
  "New dataset helps measure flood prediction in river basins",
  "Local robotics lab shares an open teaching platform",
  "Students evaluate computer vision in crop monitoring",
  "Regional institute publishes a guide to data science practice",
  "Research group measures energy use in model training",
  "Software teams test accessibility tools for developers",
  "Teachers explore feedback tools for programming courses",
  "Researchers study how language models handle local idioms",
  "Open research project maps air quality with low cost sensors",
  "Engineering students demonstrate a mobile navigation prototype",
  "University hosts workshop on responsible model evaluation",
  "Research team publishes a benchmark for document reading",
  "New computing curriculum adds practical data analysis",
  "Students compare image models on a shared dataset",
];

function fixture(length) {
  const stories = Array.from({ length }, (_, index) => {
    const id = `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
    return {
      id,
      headline:
        index === 0
          ? "Can AI help students?"
          : headlines[index % headlines.length],
      deck: "A closer look at the findings",
      section: sections[index % 4].id,
      summary:
        "Researchers report a new computing method, with results in the published study. The team describes its limits — including the range 20–36. Special characters: & % $ # _ { } ~ ^ \\ and Greek β, smart quotes “study”, Pakistan پاکستان and emoji 😀. President Erdoğan met Łukasz in Kraków.",
      editorialReason:
        "Students in Pakistan can examine the method in their coursework.",
      finalScore: 8,
      keyFacts: [{ label: "Result", value: "50% in the study" }],
      sources: [
        {
          name: "Example Research",
          url: "https://example.test/paper%20one#results",
          publishedAt: null,
        },
      ],
      ...(index < 3
        ? {
            imagePath: `images/${id}.png`,
            imageCredit:
              index === 0
                ? "Photo courtesy: Example Research"
                : "Illustration: AI-generated",
          }
        : {}),
    };
  });
  const counts = new Map();
  const items = stories.map((story) => {
    const order = (counts.get(story.section) ?? 0) + 1;
    counts.set(story.section, order);
    return {
      storyId: story.id,
      section: story.section,
      order,
      presentation: order === 1 ? "feature" : "standard",
    };
  });
  return {
    title: "December issue",
    template,
    stories,
    plan: { items, editorNote: "", provider: "fallback", warning: null },
    editorNote: "Dear reader, this issue explores computing research.",
    editorNoteApproved: true,
  };
}

test("editorial punctuation and statement headings", () => {
  assert.equal(
    normalizeEditorialText("Range 20–36 — Results… ↗"),
    "Range 20 to 36. Results...",
  );
  assert.equal(isStatementHeadline("Can AI help?"), false);
  assert.equal(isStatementHeadline("AI helps students"), true);
});

test("question headline warnings name the story for desk editing", () => {
  const warnings = questionHeadlineWarnings([
    { id: "one", headline: "Can AI help students?" },
    { id: "two", headline: "AI helps students" },
    { id: "three", headline: 'Is this ready?"' },
  ]);
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /one.*Can AI help students\?/);
  assert.match(warnings[1], /three.*Is this ready/);
});

test("PDF escaping retains supported text and reports removed code points once", () => {
  const result = escapeTex("Café β → —  پاکستان 😀 😀 東京");
  assert.match(result.tex, /Café/);
  assert.ok(result.tex.includes("\\ensuremath{\\beta}"));
  assert.ok(result.tex.includes("\\ensuremath{\\rightarrow}"));
  assert.doesNotMatch(result.tex, /[پاکستان😀東京]| {2}/u);
  assert.equal(
    result.removedCharacters.filter((character) => character === "😀").length,
    1,
  );
  assert.ok(result.removedCharacters.includes("東"));
});

test("PDF escaping preserves Latin letters and folds unsupported accents", () => {
  const result = escapeTex("Erdoğan Łukasz Kraków ș پاکستان 😀");
  assert.equal(result.tex, "Erdoğan Łukasz Kraków s ");
  assert.ok(result.removedCharacters.includes("پ"));
  assert.ok(result.removedCharacters.includes("😀"));
  assert.ok(!result.removedCharacters.includes("ș"));
});

test("print layout includes links, tables, credits and clean headings", async () => {
  const input = fixture(16);
  const { tex, removedCharacters } = await renderMagazineTex(input);
  assert.doesNotMatch(tex, /[—–↗→↩▸◆…پاکستان😀]/u);
  assert.ok(removedCharacters.includes("پ"));
  assert.ok(removedCharacters.includes("😀"));
  assert.doesNotMatch(
    tex,
    /DRAFT -- NOT REVIEWED|Draft, not yet reviewed|Slowing down the news|Can AI help\?/,
  );
  for (const marker of [
    "\\href{",
    "\\hyperref[story-",
    "\\pageref*{story-",
    "At a glance",
    "Why it matters for Pakistan",
    "REFERENCES",
    "Photo courtesy: Example Research",
    "20 to 36",
    "\\MIframe{",
  ]) {
    assert.ok(tex.includes(marker), marker);
  }
  if (process.env.WRITE_LATEX_SMOKE === "1") {
    await mkdir("latex/images", { recursive: true });
    for (const [index, story] of input.stories.slice(0, 3).entries())
      await writeFile(
        `latex/${story.imagePath}`,
        await readFile(
          new URL(
            `./fixtures/magazine/illustration-${index + 1}.png`,
            import.meta.url,
          ),
        ),
      );
    await writeFile("latex/generated-render-smoke.tex", tex);
  }
});

test("long contents flow separately and unreviewed notes have a discreet marker", async () => {
  const input = fixture(50);
  input.editorNoteApproved = false;
  const { tex } = await renderMagazineTex(input);
  assert.match(tex, /\\begin\{multicols\}\{2\}/);
  assert.match(tex, /Draft, not yet reviewed by an editor/);
  assert.equal((tex.match(/\\label\{story-/g) ?? []).length, 50);
});

test("pagination bounds and duplicate source preservation", () => {
  assert.deepEqual(pagination({ page: "2", pageSize: "100" }), {
    page: 2,
    pageSize: 50,
    from: 50,
    to: 99,
  });
  assert.equal(pagination({ page: "-1", pageSize: "bad" }).pageSize, 20);
  const base = {
    finalScore: 8,
    firstSeenAt: "2026-12-18T00:00:00Z",
    sources: [],
  };
  const result = collapseDuplicateStories([
    {
      ...base,
      id: "a",
      headline: "Nvidia Jensen Huang reinstated as CEO",
      sources: [{ name: "A", url: "https://a.test", publishedAt: null }],
    },
    {
      ...base,
      id: "b",
      headline: "Nvidia Jensen Huang CEO return",
      sources: [{ name: "B", url: "https://b.test", publishedAt: null }],
      imagePath: "images/example.png",
    },
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].sources.length, 2);
  assert.equal(result[0].imagePath, "images/example.png");
});

test("related event headlines group while unrelated partnerships stay separate", () => {
  assert.equal(
    sameNamedEvent(
      "Nvidia reinstates Jensen Huang as CEO",
      "Nvidia stocks retreat after Huang's return",
    ),
    true,
  );
  assert.equal(
    sameNamedEvent(
      "Nvidia reinstates Jensen Huang as CEO",
      "Asian chip stocks rise as Nvidia brings back Huang",
    ),
    true,
  );
  assert.equal(
    sameNamedEvent(
      "OpenAI and Chile announce a research partnership",
      "OpenAI and NATO discuss research priorities",
    ),
    false,
  );
});
