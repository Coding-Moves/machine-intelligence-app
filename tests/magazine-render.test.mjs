import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";
import test from "node:test";
import { renderMagazineTex } from "../lib/magazine/render.ts";
import {
  normalizeEditorialText,
  isStatementHeadline,
} from "../lib/magazine/editorial-text.ts";
import { collapseDuplicateStories } from "../lib/magazine/dedupe.ts";
import { pagination } from "../lib/pagination.ts";

function png() {
  function chunk(type, data) {
    const content = Buffer.concat([Buffer.from(type), data]);
    let crc = 0xffffffff;
    for (const byte of content) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++)
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    const result = Buffer.alloc(12 + data.length);
    result.writeUInt32BE(data.length);
    content.copy(result, 4);
    result.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 8 + data.length);
    return result;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.from([0, 24, 96, 140, 255]))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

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

function fixture(length) {
  const stories = Array.from({ length }, (_, index) => {
    const id = `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
    return {
      id,
      headline:
        index === 0
          ? "Can AI help students?"
          : `Computing research update ${index + 1}`,
      deck: "A closer look at the findings",
      section: sections[index % 4].id,
      summary:
        "Researchers report a new computing method, with results in the published study. The team describes its limits — including the range 20–36. Special characters: & % $ # _ { } ~ ^ \\ and Greek β, smart quotes “study”.",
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

test("print layout includes links, tables, credits and clean headings", async () => {
  const input = fixture(16);
  const tex = await renderMagazineTex(input);
  assert.doesNotMatch(tex, /[—–↗→↩▸◆…]/);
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
    for (const story of input.stories.slice(0, 3))
      await writeFile(`latex/${story.imagePath}`, png());
    await writeFile("latex/generated-render-smoke.tex", tex);
  }
});

test("long contents flow separately and unreviewed notes have a discreet marker", async () => {
  const input = fixture(50);
  input.editorNoteApproved = false;
  const tex = await renderMagazineTex(input);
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
