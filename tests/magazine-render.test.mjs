import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";
import test from "node:test";
import { escapeTex } from "../lib/magazine/escape.ts";
import {
  isMagazineImagePath,
  magazineImageFileName,
} from "../lib/magazine/image-file.ts";
import { renderMagazineTex } from "../lib/magazine/render.ts";

const SMOKE_JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDACgcHiMeGSgjISMtKygwPGRBPDc3PHtYXUlkkYCZlo+AjIqgtObDoKrarYqMyP/L2u71////m8H////6/+b9//j/2wBDASstLTw1PHZBQXb4pYyl+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAT/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAA//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJgDAf/Z",
  "base64",
);

function createSmokePng() {
  function chunk(type, data) {
    const typeBytes = Buffer.from(type);
    const content = Buffer.concat([typeBytes, data]);
    let crc = 0xffffffff;
    for (const byte of content) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit += 1) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    const result = Buffer.alloc(12 + data.length);
    result.writeUInt32BE(data.length, 0);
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

test("LaTeX text escaping protects TeX syntax and control characters", () => {
  assert.equal(
    escapeTex("A&B 50% $x_1$ #tag {draft} ~ ^ \\input{secret}\u0001 — dash –"),
    "A\\&B 50\\% \\$x\\_1\\$ \\#tag \\{draft\\} \\textasciitilde{} \\textasciicircum{} \\textbackslash{}input\\{secret\\} --- dash ---",
  );
});

test("scientific Greek letters and operators use portable TeX math", () => {
  assert.equal(
    escapeTex("μm / 5 µm; β ≤ 50; ΔT ≈ 2 °C"),
    "\\ensuremath{\\mu}m / 5 \\ensuremath{\\mu}m; \\ensuremath{\\beta} \\ensuremath{\\le} 50; \\ensuremath{\\Delta}T \\ensuremath{\\approx} 2 \\textdegree{}C",
  );
});

test("magazine image paths accept only story-scoped PNG and JPEG files", () => {
  const storyId = "11111111-1111-4111-8111-111111111111";
  assert.equal(
    magazineImageFileName(storyId, "drafts/image.JPG"),
    `${storyId}.jpg`,
  );
  assert.equal(
    magazineImageFileName(storyId, "drafts/image.jpeg"),
    `${storyId}.jpeg`,
  );
  assert.equal(magazineImageFileName(storyId, "drafts/image.svg"), null);
  assert.equal(magazineImageFileName("../secret", "image.jpg"), null);
  assert.equal(isMagazineImagePath(`images/${storyId}.jpg`), true);
  assert.equal(isMagazineImagePath(`images/${storyId}.png`), true);
  assert.equal(isMagazineImagePath("../../secret.jpg"), false);
});

test("magazine renderer escapes hostile story text and keeps notes clearly labeled", async () => {
  const storyId = "11111111-1111-4111-8111-111111111111";
  const briefStoryId = "22222222-2222-4222-8222-222222222222";
  const jpegStoryId = "33333333-3333-4333-8333-333333333333";
  const tex = await renderMagazineTex({
    title: "Test issue: AI & 50%",
    template: {
      publicationName: "Machine Intelligence",
      coverSubtitle: "Research & reporting",
      coverTagline: "A safe {draft}",
      backCoverNote: "A student publication from NFC IET Multan.",
      supervisorName: "Dr. Example",
      supervisorTitle: "Head of Department",
      editors: ["Student Editor"],
      theme: "ocean",
      sections: [
        { id: "pakistan", label: "Pakistan", slots: 1 },
        { id: "global", label: "Global", slots: 4 },
        { id: "research", label: "Research", slots: 3 },
        { id: "industry", label: "Industry", slots: 4 },
      ],
    },
    plan: {
      items: [
        { storyId, section: "pakistan", order: 1, presentation: "feature" },
        {
          storyId: briefStoryId,
          section: "pakistan",
          order: 2,
          presentation: "brief",
        },
        {
          storyId: jpegStoryId,
          section: "global",
          order: 1,
          presentation: "feature",
        },
      ],
      editorNote: "",
      provider: "fallback",
      warning: null,
    },
    stories: [
      {
        id: storyId,
        headline: "AI & 50% \\input{secret}",
        summary:
          "The report says 50% and includes {editor} text with $values_1$, μm, β, and values ≤ 50. Scientific symbols: α γ δ ε ϵ ζ η θ ϑ ι κ λ ν ξ ο π ϖ ρ ϱ σ ς τ υ φ ϕ χ ψ ω Α Β Γ Δ Ε Ζ Η Θ Ι Κ Λ Μ Ν Ξ Ο Π Ρ Σ Τ Υ Φ Χ Ψ Ω; operators ≥ ≈ ≠ × ÷ ± ∓ ∞ ∑ ∏ ∂ ∇ ∈ ∉ ∝ → ← ↔ ⇒ ⇐ ⇔; 20 °C.",
        section: "pakistan",
        imagePath: `images/${storyId}.png`,
        finalScore: 8,
        keyFacts: [{ label: "Result", value: "50% & tested" }],
        sources: [
          {
            name: "Example Source",
            url: "https://example.test/story?a=1&b=2",
            publishedAt: null,
          },
        ],
      },
      {
        id: briefStoryId,
        headline: "A second eligible story",
        summary:
          "This story is rendered as a brief because the section target is one.",
        section: "pakistan",
        imagePath: "../../secret.tex",
        finalScore: 5,
        keyFacts: [],
        sources: [],
      },
      {
        id: jpegStoryId,
        headline: "An AI research story with a JPEG illustration",
        summary: "Researchers explain a new method in a peer-reviewed study.",
        section: "global",
        imagePath: `images/${jpegStoryId}.jpg`,
        finalScore: 7,
        keyFacts: [],
        sources: [],
      },
    ],
    editorNote: "A draft note for the editors to review before publication.",
    editorNoteApproved: false,
  });

  assert.match(tex, /DRAFT -- NOT REVIEWED/);
  assert.match(tex, /Machine Intelligence/);
  assert.match(tex, /Academic supervision/);
  assert.match(tex, /Dr\. Example/);
  assert.match(tex, /\\section\*\{In This Issue\}/);
  assert.match(tex, new RegExp(`\\\\hyperref\\[story-${storyId}\\]`));
  assert.match(tex, new RegExp(`\\\\label\\{story-${storyId}\\}`));
  assert.match(
    tex,
    new RegExp(`\\\\includegraphics\\[[^\\]]+\\]\\{images/${storyId}\\.png\\}`),
  );
  assert.match(
    tex,
    new RegExp(
      `\\\\includegraphics\\[[^\\]]+\\]\\{images/${jpegStoryId}\\.jpg\\}`,
    ),
  );
  assert.doesNotMatch(tex, /secret\.tex/);
  assert.doesNotMatch(tex, /STORIES BEYOND SECTION TARGET/);
  assert.doesNotMatch(tex, /APPROVED STORIES/);
  assert.match(tex, /A second eligible story/);
  assert.match(tex, /\\small This story is rendered as a brief/);
  assert.match(tex, /AI \\& 50\\% \\textbackslash\{\}input/);
  assert.match(tex, /\\ensuremath\{\\mu\}m/);
  assert.match(tex, /\\ensuremath\{\\beta\}.*\\ensuremath\{\\le\} 50/);
  assert.doesNotMatch(tex, /\\input\{secret\}/);
  assert.match(tex, /50\\% \\& tested/);
  if (process.env.WRITE_LATEX_SMOKE === "1") {
    await writeFile("latex/generated-render-smoke.tex", tex, "utf8");
    await mkdir("latex/images", { recursive: true });
    await writeFile(`latex/images/${storyId}.png`, createSmokePng());
    await writeFile(`latex/images/${jpegStoryId}.jpg`, SMOKE_JPEG);
  }
});

test("large issue contents remain a separate, linked list", async () => {
  const sections = [
    { id: "pakistan", label: "Pakistan", slots: 3 },
    { id: "global", label: "Global", slots: 3 },
    { id: "research", label: "Research", slots: 3 },
    { id: "industry", label: "Industry", slots: 3 },
  ];
  const counts = new Map(sections.map((section) => [section.id, 0]));
  const stories = Array.from({ length: 50 }, (_, index) => {
    const id = `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
    const section = sections[index % sections.length].id;
    return {
      id,
      headline: `AI research story ${index + 1} explains a new computing result`,
      summary:
        "Researchers describe a computing method, report its limits, and explain how the result changes an existing technical approach.",
      section,
      finalScore: 10 - (index % 10),
      keyFacts: [],
      sources: [
        {
          name: "Example Source",
          url: "https://example.test/research",
          publishedAt: null,
        },
      ],
    };
  });
  const tex = await renderMagazineTex({
    title: "Fifty story issue",
    template: {
      publicationName: "Machine Intelligence",
      coverSubtitle: "AI and computing",
      coverTagline: "Research and reporting",
      backCoverNote: "A student publication.",
      supervisorName: "Dr. Example",
      supervisorTitle: "Head of Department",
      editors: ["Student Editor"],
      theme: "ocean",
      sections,
    },
    plan: {
      items: stories.map((story) => {
        const order = (counts.get(story.section) ?? 0) + 1;
        counts.set(story.section, order);
        return {
          storyId: story.id,
          section: story.section,
          order,
          presentation: order === 1 ? "feature" : "brief",
        };
      }),
      editorNote: "",
      provider: "fallback",
      warning: null,
    },
    stories,
    editorNote: "A draft note for editors to review.",
    editorNoteApproved: false,
  });

  assert.equal((tex.match(/\\item \\hyperref\[story-/g) ?? []).length, 50);
  assert.equal((tex.match(/\\label\{story-/g) ?? []).length, 50);
  assert.match(tex, /\\begin\{multicols\}\{2\}/);
  assert.doesNotMatch(tex, /STORIES BEYOND SECTION TARGET/);

  if (process.env.WRITE_LATEX_SMOKE === "1") {
    await writeFile("latex/generated-render-smoke.tex", tex, "utf8");
    await mkdir("latex/images", { recursive: true });
  }
});
