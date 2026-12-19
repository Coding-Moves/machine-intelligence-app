import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { escapeTex as escapeRawTex } from "./escape.ts";
import { normalizeEditorialText } from "./editorial-text.ts";
import type { MagazineTemplate } from "./template.ts";
import type { IssuePlan, PlanStory } from "./plan.ts";
import { sortPlanItems } from "./layout.ts";
import { isMagazineImagePath } from "./image-file.ts";

export type RenderStory = PlanStory & {
  sources: { name: string; url: string; publishedAt: string | null }[];
  imagePath?: string;
  imageCredit?: string;
};

const themes = {
  classic: {
    navy: "0C2D5E",
    accent: "1E5AA8",
    lightblue: "E9F1FB",
    redaccent: "C8202F",
    lightred: "FDEEF0",
    ink: "1A2230",
    muted: "6B7F96",
  },
  ocean: {
    navy: "123C58",
    accent: "1676A0",
    lightblue: "E7F5FA",
    redaccent: "A83B42",
    lightred: "FCEFF0",
    ink: "17243A",
    muted: "5E6878",
  },
  forest: {
    navy: "18372B",
    accent: "28735A",
    lightblue: "E8F3EC",
    redaccent: "A83B42",
    lightred: "FCEFF0",
    ink: "18372B",
    muted: "63766B",
  },
  mono: {
    navy: "252A30",
    accent: "343A40",
    lightblue: "EFF0F1",
    redaccent: "525960",
    lightred: "F2F2F2",
    ink: "202428",
    muted: "697077",
  },
} as const;

function createTexTools() {
  const removedCharacters = new Set<string>();
  const tex = (value: string) => {
    const result = escapeRawTex(normalizeEditorialText(value));
    result.removedCharacters.forEach((character) =>
      removedCharacters.add(character),
    );
    return result.tex;
  };
  const headlineTex = (value: string) => tex(value.replace(/\?\s*$/, ""));
  function paragraphs(value: string) {
    return value
      .trim()
      .split(/\n\s*\n/)
      .map((p) => tex(p.replace(/\s*\n\s*/g, " ")))
      .filter(Boolean)
      .join("\n\n\\par\n\n");
  }
  return { tex, headlineTex, paragraphs, removedCharacters };
}

type TexTools = ReturnType<typeof createTexTools>;

function safeHref(raw: string) {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    url.username = "";
    url.password = "";
    return url.toString().replace(/([%#&])/g, "\\$1");
  } catch {
    return null;
  }
}

function imagePath(story?: RenderStory) {
  return story?.imagePath && isMagazineImagePath(story.imagePath)
    ? story.imagePath
    : null;
}

function image(story: RenderStory, height: string, tools: TexTools) {
  const { tex } = tools;
  const path = imagePath(story);
  if (!path) return "";
  return `\\MIframe{${path}}{${height}}\n{\\raggedleft\\scriptsize\\color{muted}${tex(story.imageCredit || "Illustration: AI-generated")}\\par}`;
}

function orderedStories(
  plan: IssuePlan,
  stories: RenderStory[],
  template: MagazineTemplate,
) {
  const byId = new Map(stories.map((story) => [story.id, story]));
  return sortPlanItems(plan.items, template.sections).flatMap((item) => {
    const story = byId.get(item.storyId);
    return story ? [{ ...item, story }] : [];
  });
}

function cover(
  template: MagazineTemplate,
  title: string,
  entries: ReturnType<typeof orderedStories>,
  tools: TexTools,
) {
  const { tex, headlineTex } = tools;
  const highlights = entries
    .filter((entry) => entry.presentation === "feature")
    .slice(0, 6);
  const hero = highlights.find((entry) => imagePath(entry.story))?.story;
  const path = imagePath(hero) || "images/cover-placeholder.png";
  const [firstWord, ...rest] = template.publicationName.split(/\s+/);
  const secondLine = rest.join(" ");
  return [
    "\\thispagestyle{empty}\\noindent\\MIcoverPage",
    "{\\color{lightblue}\\scriptsize NFC IET MULTAN \\textbar\\ AI DEPARTMENT}\\hfill",
    `{\\color{lightblue}\\scriptsize ${tex(title.toLocaleUpperCase())}}\\par`,
    "\\vspace{0.35cm}",
    `{\\color{white}\\fontsize{42}{46}\\selectfont\\bfseries ${tex(firstWord)}\\par}`,
    secondLine
      ? `{\\color{coverlight}\\fontsize{42}{46}\\selectfont\\bfseries ${tex(secondLine)}\\par}`
      : "",
    `{\\color{white}\\itshape ${tex(template.coverSubtitle)}\\par}`,
    `{\\color{lightblue}\\scriptsize ${tex(template.coverTagline)}\\par}`,
    "\\vspace{0.25cm}",
    `\\MIframe{${path}}{6.5cm}`,
    hero?.imageCredit
      ? `{\\raggedleft\\scriptsize\\color{lightblue}${tex(hero.imageCredit)}\\par}`
      : "",
    "\\vspace{0.2cm}",
    "\\begin{tcolorbox}[colback=white,colframe=lightblue,arc=2mm,boxrule=0.5pt]",
    "{\\color{redaccent}\\scriptsize\\bfseries IN THIS ISSUE}\\par",
    ...highlights.map(
      ({ story, section }) =>
        `{\\scriptsize\\textcolor{accent}{\\bfseries ${tex(template.sections.find((s) => s.id === section)?.label || section)}:} \\hyperref[story-${story.id}]{${headlineTex(story.headline)}}}\\par`,
    ),
    "\\end{tcolorbox}",
    `{\\color{lightblue}\\scriptsize Academic supervision: ${tex(template.supervisorName)}, ${tex(template.supervisorTitle)}\\par}`,
    `{\\color{lightblue}\\scriptsize Student editors: ${template.editors.map(tex).join(" \\textbar\\ ")}\\par}`,
    "\\clearpage",
  ].join("\n");
}

function contents(
  entries: ReturnType<typeof orderedStories>,
  template: MagazineTemplate,
  tools: TexTools,
) {
  const { tex, headlineTex } = tools;
  return [
    "{\\color{accent}\\small\\bfseries CONTENTS}\\par",
    "\\phantomsection\\label{contents}",
    "\\footnotesize\\raggedright",
    "\\hyperref[at-a-glance]{At a glance}\\hfill\\pageref{at-a-glance}\\par",
    ...template.sections.flatMap((section) => {
      const items = entries.filter((entry) => entry.section === section.id);
      if (!items.length) return [];
      return [
        `{\\color{accent}\\bfseries ${tex(section.label.toUpperCase())}}\\par`,
        ...items.map(
          ({ story }) =>
            `\\noindent\\hyperref[story-${story.id}]{${headlineTex(story.headline)}}\\hfill{\\color{redaccent}\\pageref*{story-${story.id}}}\\par`,
        ),
      ];
    }),
    "\\hyperref[references]{References}\\hfill\\pageref{references}\\par",
  ].join("\n");
}

function editorPage(
  note: string,
  approved: boolean,
  template: MagazineTemplate,
  entries: ReturnType<typeof orderedStories>,
  tools: TexTools,
) {
  const { tex, paragraphs } = tools;
  const noteText = [
    template.editorNoteTitle
      ? `{\\Large\\bfseries\\color{redaccent} ${tex(template.editorNoteTitle)}}\\par`
      : "",
    template.editorNoteSubtitle
      ? `{\\itshape\\color{accent} ${tex(template.editorNoteSubtitle)}}\\par`
      : "",
    approved
      ? ""
      : "{\\scriptsize\\color{muted}Draft, not yet reviewed by an editor}\\par",
    note.trim()
      ? paragraphs(note)
      : "The editorial note has not been drafted yet.",
    `\\par{\\small\\bfseries ${tex(template.supervisorName)}}\\par{\\small ${tex(template.supervisorTitle)}}\\par`,
  ].join("\n");
  const heading = [
    "\\MIband{EDITOR'S NOTE}{A message from the editorial desk}",
    "\\markright{Editor's note - NFC IET Multan, AI Department}",
  ].join("\n");
  if (note.length <= 700) {
    return [
      heading,
      "\\sbox{\\MItocbox}{\\begin{minipage}[t]{0.42\\linewidth}\\vspace{0pt}",
      contents(entries, template, tools),
      "\\end{minipage}}",
      "\\ifdim\\dimexpr\\ht\\MItocbox+\\dp\\MItocbox\\relax<0.72\\textheight",
      "\\noindent\\begin{minipage}[t]{0.54\\linewidth}\\vspace{0pt}",
      noteText,
      "\\end{minipage}\\hfill\\usebox{\\MItocbox}\\clearpage",
      "\\else",
      noteText,
      "\\clearpage\\MIband{CONTENTS}{Issue guide}\\begin{multicols}{2}",
      contents(entries, template, tools),
      "\\end{multicols}\\clearpage\\fi",
    ].join("\n");
  }
  return [
    heading,
    noteText,
    "\\clearpage",
    "\\MIband{CONTENTS}{Issue guide}",
    "\\begin{multicols}{2}",
    contents(entries, template, tools),
    "\\end{multicols}\\clearpage",
  ].join("\n");
}

function glance(
  entries: ReturnType<typeof orderedStories>,
  template: MagazineTemplate,
  tools: TexTools,
) {
  const { tex } = tools;
  return [
    "\\MIband{AT A GLANCE}{The issue in numbers}",
    "\\phantomsection\\label{at-a-glance}",
    "\\begin{longtable}{p{0.18\\linewidth}p{0.48\\linewidth}p{0.24\\linewidth}}",
    "\\rowcolor{navy}\\color{white}Section & \\color{white}What & \\color{white}Number \\\\ \\endhead",
    ...entries.map(({ story, section }, index) => {
      const fact = story.keyFacts[0];
      const label =
        template.sections.find((s) => s.id === section)?.label || section;
      return `${index % 2 ? "\\rowcolor{lightblue}" : ""}${tex(label)} & \\hyperref[story-${story.id}]{${tex(fact?.label || story.headline)}} & ${tex(fact?.value || "See story")} \\\\`;
    }),
    "\\end{longtable}\\clearpage",
  ].join("\n");
}

function factTable(story: RenderStory, tools: TexTools) {
  const { tex } = tools;
  const facts = story.keyFacts.slice(0, 4);
  const sources = story.sources.flatMap((source) => {
    const href = safeHref(source.url);
    return href ? [`\\href{${href}}{${tex(source.name)}}`] : [];
  });
  return [
    facts.length
      ? [
          "\\begin{tcolorbox}[breakable,colback=white,colframe=accent,arc=1mm,boxrule=0.5pt]",
          "\\begin{tabularx}{\\linewidth}{>{\\bfseries}p{0.27\\linewidth}X}",
          "\\rowcolor{navy}\\color{white}At a glance & \\color{white}Key details \\\\ \\arrayrulecolor{redaccent}\\hline",
          ...facts.map(
            (fact, index) =>
              `${index % 2 ? "\\rowcolor{lightblue}" : ""}${tex(fact.label)} & ${tex(fact.value)} \\\\`,
          ),
          "\\end{tabularx}",
          "\\end{tcolorbox}",
        ].join("\n")
      : "",
    sources.length
      ? `{\\scriptsize Read the original: ${sources.join(" \\textbar\\ ")}\\par}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function storyText(story: RenderStory, presentation: string, tools: TexTools) {
  const { tex, headlineTex, paragraphs } = tools;
  const body = paragraphs(story.summary);
  return [
    "\\Needspace{6\\baselineskip}",
    `\\phantomsection\\label{story-${story.id}}`,
    `{\\color{redaccent}\\Large\\bfseries ${headlineTex(story.headline)}\\par}`,
    `\\MItag{${tex(story.section.toUpperCase())}}\\quad\\MItag{${presentation === "feature" ? "FEATURE" : "REPORT"}}\\par`,
    story.deck
      ? `{\\itshape\\color{accent} ${headlineTex(story.deck)}\\par}`
      : "",
    presentation === "feature" ? image(story, "8cm", tools) : "",
    "\\begin{multicols}{2}",
    presentation !== "feature" ? image(story, "4.2cm", tools) : "",
    body,
    story.editorialReason ? `\\MIanalysis{${tex(story.editorialReason)}}` : "",
    "\\end{multicols}",
    factTable(story, tools),
    "\\par\\smallskip",
  ]
    .filter(Boolean)
    .join("\n");
}

function references(
  entries: ReturnType<typeof orderedStories>,
  template: MagazineTemplate,
  tools: TexTools,
) {
  const { tex, headlineTex } = tools;
  return [
    "\\clearpage\\MIband{REFERENCES}{Sources and further reading}\\phantomsection\\label{references}",
    ...template.sections.flatMap((section) => {
      const rows = entries
        .filter((entry) => entry.section === section.id)
        .flatMap(({ story }) =>
          story.sources.flatMap((source) => {
            const href = safeHref(source.url);
            if (!href) return [];
            const printed = source.url
              .split(/(?<=[/.?&=])/)
              .map(tex)
              .join("\\allowbreak{}");
            return [
              `${headlineTex(story.headline)} & \\href{${href}}{${tex(source.name)}}\\par{\\scriptsize ${printed}} \\\\`,
            ];
          }),
        );
      if (!rows.length) return [];
      return [
        `{\\color{navy}\\large\\bfseries ${tex(section.label)}}\\par`,
        "\\begin{longtable}{p{0.40\\linewidth}p{0.52\\linewidth}}",
        "\\rowcolor{navy}\\color{white}Story & \\color{white}Source \\\\ \\endhead",
        ...rows,
        "\\end{longtable}",
      ];
    }),
  ].join("\n");
}

function backCover(template: MagazineTemplate, title: string, tools: TexTools) {
  const { tex, paragraphs } = tools;
  return [
    "\\clearpage\\thispagestyle{empty}\\noindent\\MIbackPage",
    "\\begin{center}\\vspace*{3cm}",
    `{\\color{white}\\Huge\\bfseries ${tex(template.publicationName.split(/\s+/)[0])}\\par}`,
    `{\\color{coverlight}\\Huge\\bfseries ${tex(template.publicationName.split(/\s+/).slice(1).join(" "))}\\par}`,
    `{\\color{lightblue} ${tex(title)}\\par}`,
    "\\vspace{1cm}",
    `{\\color{white} ${paragraphs(template.backCoverNote)}\\par}`,
    "\\vspace{1cm}",
    `{\\color{lightblue}\\small Academic supervision: ${tex(template.supervisorName)}, ${tex(template.supervisorTitle)}\\par}`,
    `{\\color{lightblue}\\small Student editors: ${template.editors.map(tex).join(" \\textbar\\ ")}\\par}`,
    "\\vfill",
    "{\\color{lightblue}\\scriptsize News photos are used with credit to their original publishers. All other images are AI-generated illustrations.\\par}",
    "\\end{center}",
  ].join("\n");
}

export async function renderMagazineTex(input: {
  title: string;
  template: MagazineTemplate;
  plan: IssuePlan;
  stories: RenderStory[];
  editorNote: string;
  editorNoteApproved: boolean;
}) {
  const file = await readFile(
    join(process.cwd(), "latex/templates/issue.tex"),
    "utf8",
  );
  const tools = createTexTools();
  const { tex, headlineTex, paragraphs } = tools;
  const entries = orderedStories(input.plan, input.stories, input.template);
  const sections = input.template.sections.flatMap((section) => {
    const items = entries.filter((entry) => entry.section === section.id);
    if (!items.length) return [];
    const normal = items.filter((entry) => entry.presentation !== "brief");
    const briefs = items.filter((entry) => entry.presentation === "brief");
    const briefRows = Array.from(
      { length: Math.ceil(briefs.length / 2) },
      (_, index) => {
        const cells = briefs
          .slice(index * 2, index * 2 + 2)
          .map(({ story }) =>
            [
              `\\phantomsection\\label{story-${story.id}}{\\color{redaccent}\\bfseries ${headlineTex(story.headline)}}\\par`,
              story.deck
                ? `{\\itshape\\color{accent} ${headlineTex(story.deck)}}\\par`
                : "",
              paragraphs(story.summary),
            ].join("\n"),
          );
        return (
          cells
            .map(
              (cell) =>
                `\\begin{minipage}[t]{0.47\\linewidth}\\vspace{0pt}\n${cell}\n\\end{minipage}`,
            )
            .join("\\hfill") + "\\par\\smallskip"
        );
      },
    );
    const header = `${section.label} - NFC IET Multan, AI Department - ${input.title}`;
    return [
      "\\clearpage",
      `\\markright{${tex(header)}}`,
      `\\MIband{${tex(section.label.toUpperCase())}}{Issue section}`,
      ...normal.map(({ story, presentation }) =>
        storyText(story, presentation, tools),
      ),
      briefs.length
        ? [
            "\\begin{tcolorbox}[breakable,colback=lightred,colframe=redaccent,arc=2mm]",
            "{\\color{redaccent}\\bfseries In brief}\\par",
            ...briefRows,
            "\\end{tcolorbox}",
          ].join("\n")
        : "",
    ];
  });
  const document = [
    `\\hypersetup{pdftitle={${tex(input.title)}},pdfauthor={${tex(input.template.supervisorName)}}}`,
    cover(input.template, input.title, entries, tools),
    editorPage(
      input.editorNote,
      input.editorNoteApproved,
      input.template,
      entries,
      tools,
    ),
    glance(entries, input.template, tools),
    ...sections,
    references(entries, input.template, tools),
    backCover(input.template, input.title, tools),
  ].join("\n\n");
  const colors = Object.entries(themes[input.template.theme])
    .map(([name, hex]) => `\\definecolor{${name}}{HTML}{${hex}}`)
    .join("\n");
  return {
    tex: file.replace("{{COLORS}}", colors).replace("{{DOCUMENT}}", document),
    removedCharacters: [...tools.removedCharacters],
  };
}
