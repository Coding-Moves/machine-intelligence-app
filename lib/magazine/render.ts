import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { escapeTex as escapeRawTex } from "./escape.ts";
import { normalizeEditorialText } from "./editorial-text.ts";

function escapeTex(value: string) {
  return escapeRawTex(normalizeEditorialText(value));
}
import type { MagazineTemplate } from "./template.ts";
import type { IssuePlan, PlanStory } from "./plan.ts";
import { sortPlanItems } from "./layout.ts";
import { isMagazineImagePath } from "./image-file.ts";

export type RenderStory = PlanStory & {
  sources: { name: string; url: string; publishedAt: string | null }[];
  imagePath?: string;
  imageCredit?: string;
};

const themeColors = {
  classic: { accent: "1E5AA8", ink: "1A2230", muted: "6B7F96", paper: "E9F1FB" },
  ocean: { accent: "1676A0", ink: "17243A", muted: "5E6878", paper: "F1F8FC" },
  forest: { accent: "28735A", ink: "18372B", muted: "63766B", paper: "F5F8F5" },
  mono: { accent: "343A40", ink: "202428", muted: "697077", paper: "F7F7F6" },
} as const;

const sectionDescriptions: Record<
  MagazineTemplate["sections"][number]["id"],
  string
> = {
  pakistan: "Policy, technology, and research affecting Pakistan",
  global: "Developments from the wider technology world",
  research: "New methods, evidence, and scientific work",
  industry: "Organizations, products, and the business of AI",
};

function renderParagraphs(value: string) {
  return value
    .trim()
    .split(/\n\s*\n/)
    .map((paragraph) => escapeTex(paragraph.replace(/\s*\n\s*/g, " ")))
    .filter(Boolean)
    .join("\n\n\\par\n\n");
}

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

function renderCover(
  template: MagazineTemplate,
  issueTitle: string,
  plan: IssuePlan,
  stories: RenderStory[],
) {
  const color = themeColors[template.theme];
  const storyById = new Map(stories.map((story) => [story.id, story]));
  const highlights = sortPlanItems(plan.items, template.sections)
    .filter((item) => item.presentation === "feature")
    .slice(0, 4)
    .map((item) => storyById.get(item.storyId)?.headline)
    .filter((headline): headline is string => Boolean(headline));

  return [
    "\\thispagestyle{empty}",
    `\\pagecolor[HTML]{${color.paper}}`,
    "\\begin{center}",
    "\\vspace*{0.75cm}",
    `\\textcolor[HTML]{${color.accent}}{\\rule{0.2\\linewidth}{3pt}}\\par`,
    "\\vspace{0.35cm}",
    `{\\color[HTML]{${color.muted}}\\small\\bfseries NFC IET MULTAN \\textbar\\ AI DEPARTMENT}\\par`,
    "\\vspace{1.1cm}",
    `{\\color[HTML]{${color.ink}}\\fontsize{34}{38}\\selectfont\\bfseries ${escapeTex(template.publicationName)}\\par}`,
    "\\vspace{0.45cm}",
    `{\\color[HTML]{${color.accent}}\\Large ${escapeTex(template.coverSubtitle)}\\par}`,
    "\\vspace{0.35cm}",
    `{\\color[HTML]{${color.muted}}\\normalsize\\itshape ${escapeTex(template.coverTagline)}\\par}`,
    "\\vspace{0.6cm}",
    `\\textcolor[HTML]{${color.accent}}{\\rule{0.72\\linewidth}{0.6pt}}\\par`,
    "\\vspace{0.55cm}",
    `{\\color[HTML]{${color.ink}}\\Large\\bfseries ${escapeTex(issueTitle)}\\par}`,
    "\\vspace{0.8cm}",
    highlights.length
      ? [
          "\\begin{minipage}{0.78\\linewidth}",
          `{\\color[HTML]{${color.accent}}\\small\\bfseries INSIDE THIS ISSUE}\\par`,
          "\\vspace{0.2cm}",
          "\\begin{itemize}[leftmargin=1.2em,itemsep=5pt,topsep=2pt]",
          ...highlights.map(
            (headline) => `\\item \\small ${escapeTex(headline)}`,
          ),
          "\\end{itemize}",
          "\\end{minipage}",
        ].join("\n")
      : "",
    "\\vfill",
    `\\textcolor[HTML]{${color.accent}}{\\rule{0.72\\linewidth}{0.6pt}}\\par`,
    "\\vspace{0.4cm}",
    `{\\color[HTML]{${color.ink}}\\small\\textbf{Student editors}\\par}`,
    `\\small ${template.editors.map(escapeTex).join(" \\textbar\\ ")}\\par`,
    "\\vspace{0.25cm}",
    `\\footnotesize ${escapeTex(template.supervisorName)} \\textbar\\ ${escapeTex(template.supervisorTitle)}\\par`,
    "\\end{center}",
    "\\clearpage",
    "\\nopagecolor",
  ].join("\n");
}

function renderContentsColumn(
  plan: IssuePlan,
  stories: RenderStory[],
  sections: MagazineTemplate["sections"],
) {
  const headlineById = new Map(
    stories.map((story) => [story.id, story.headline]),
  );
  const orderedItems = sortPlanItems(plan.items, sections);
  const contents = sections
    .map((section) => {
      const items = orderedItems.filter((item) => item.section === section.id);
      if (!items.length) return "";
      const entries = items
        .map((item) => {
          const headline = headlineById.get(item.storyId);
          if (!headline) return "";
          const label = `story-${item.storyId}`;
          return [
            "\\noindent",
            `\\hyperref[${label}]{${escapeTex(headline)}}`,
            `\\hfill{\\color{accent}\\hyperref[${label}]{\\pageref*{${label}}}}\\par`,
            "\\vspace{0.12em}",
          ].join(" ");
        })
        .filter(Boolean)
        .join("\n");
      return [
        `\\vspace{0.4em}{\\color{accent}\\scriptsize\\bfseries ${escapeTex(section.label.toLocaleUpperCase())}}\\par`,
        "\\vspace{0.12em}",
        entries,
      ].join("\n");
    })
    .filter(Boolean)
    .join("\n");
  const pageEntry = (label: string, title: string) =>
    `\\noindent\\hyperref[${label}]{${escapeTex(title)}}\\hfill{\\color{accent}\\hyperref[${label}]{\\pageref*{${label}}}}\\par\\vspace{0.12em}`;

  return [
    "\\vspace{0pt}",
    "{\\color{accent}\\small\\bfseries CONTENTS}\\par",
    "\\vspace{0.25em}",
    "\\footnotesize\\raggedright",
    pageEntry("at-a-glance", "At a glance: selected stories and key details"),
    "\\vspace{0.25em}",
    contents,
    "\\vspace{0.35em}",
    pageEntry("references", "References: sources and further reading"),
  ].join("\n");
}

function renderEditorPage(
  note: string,
  approved: boolean,
  template: MagazineTemplate,
  plan: IssuePlan,
  stories: RenderStory[],
) {
  const state = approved ? "" : "{\\scriptsize\\color{muted}Draft, not yet reviewed by an editor}\\par";
  const body = note.trim()
    ? renderParagraphs(note)
    : "The editorial note has not been drafted yet.";
  return [
    "\\noindent\\begin{minipage}[t]{0.55\\linewidth}",
    "\\vspace{0pt}",
    "{\\color{accent}\\scriptsize\\bfseries EDITOR'S NOTE}\\par",
    "\\vspace{0.35em}",
    `{\\Large\\bfseries ${escapeTex(template.editorNoteTitle || "Editor’s note")}}\\par`,
    "\\vspace{0.15em}",
    template.editorNoteSubtitle ? `{\\large\\itshape\\color{muted} ${escapeTex(template.editorNoteSubtitle)}}\\par` : "",
    "\\vspace{0.5em}",
    state,
    "\\par\\vspace{0.4em}",
    "\\small",
    body,
    "\\vspace{0.7em}",
    `\\begin{flushright}\\footnotesize\\textbf{${escapeTex(template.supervisorName)}}\\\\${escapeTex(template.supervisorTitle)}\\end{flushright}`,
    "\\end{minipage}\\hfill",
    "\\begin{minipage}[t]{0.415\\linewidth}",
    renderContentsColumn(plan, stories, template.sections),
    "\\end{minipage}",
    "\\clearpage",
  ].join("\n");
}

function renderAtAGlance(
  plan: IssuePlan,
  stories: RenderStory[],
  sections: MagazineTemplate["sections"],
) {
  const storyById = new Map(stories.map((story) => [story.id, story]));
  const orderedItems = sortPlanItems(plan.items, sections);
  const includedSections = new Set(orderedItems.map((item) => item.section));
  const entries = orderedItems
    .map((item) => {
      const story = storyById.get(item.storyId);
      const section = sections.find((value) => value.id === item.section);
      if (!story || !section) return "";
      const keyFact = story.keyFacts[0];
      return [
        "\\item[]",
        `{\\color{accent}\\scriptsize\\bfseries ${escapeTex(section.label.toLocaleUpperCase())}}\\par`,
        `\\textbf{${escapeTex(story.headline)}}`,
        keyFact
          ? `\\par{\\scriptsize\\color{muted}${escapeTex(keyFact.label)}: ${escapeTex(keyFact.value)}}`
          : "",
      ].join("\n");
    })
    .filter(Boolean)
    .join("\n\\vspace{0.45em}\n");

  return [
    "\\phantomsection\\label{at-a-glance}",
    "\\section*{At a glance}",
    `{\\color{muted}A quick guide to ${orderedItems.length} selected stories across ${includedSections.size} section${includedSections.size === 1 ? "" : "s"}.}\\par`,
    "\\vspace{0.45em}",
    "\\begin{multicols}{2}",
    "\\footnotesize\\raggedcolumns",
    "\\begin{itemize}[label={},leftmargin=0pt,itemsep=0pt,topsep=0pt,parsep=0pt]",
    entries,
    "\\end{itemize}",
    "\\end{multicols}",
    "\\clearpage",
  ].join("\n");
}

function renderReferences(
  plan: IssuePlan,
  stories: RenderStory[],
  sections: MagazineTemplate["sections"],
) {
  const storyById = new Map(stories.map((story) => [story.id, story]));
  const entries = sortPlanItems(plan.items, sections)
    .map((item) => {
      const story = storyById.get(item.storyId);
      if (!story?.sources.length) return "";
      const references = story.sources
        .map((source) => {
          const href = safeHref(source.url);
          if (!href) return "";
          const date = source.publishedAt
            ? new Date(source.publishedAt).toLocaleDateString("en", {
                month: "short",
                year: "numeric",
                timeZone: "UTC",
              })
            : "";
          return `\\noindent\\href{${href}}{${escapeTex(source.name)}}${date ? `, ${escapeTex(date)}` : ""}\\par`;
        })
        .filter(Boolean)
        .join("\\vspace{0.1em}\n");
      return [
        "\\Needspace{3\\baselineskip}",
        `\\noindent\\textbf{${escapeTex(story.headline)}}\\par`,
        "\\vspace{0.12em}",
        references,
        "\\vspace{0.55em}",
      ].join("\n");
    })
    .filter(Boolean)
    .join("\n");

  return [
    "\\clearpage",
    "\\thispagestyle{fancy}",
    "\\phantomsection\\label{references}",
    "\\section*{References}",
    "{\\color{muted}Sources linked from the stories in this issue.}\\par",
    "\\vspace{0.45em}",
    "\\begin{multicols}{2}",
    "\\footnotesize\\raggedcolumns",
    entries || "No source links are available in this draft.",
    "\\end{multicols}",
  ].join("\n");
}

function renderBackCover(
  title: string,
  template: MagazineTemplate,
  theme: keyof typeof themeColors,
) {
  const color = themeColors[theme];
  const note = template.backCoverNote
    ? renderParagraphs(template.backCoverNote)
    : "";
  return [
    "\\clearpage",
    "\\thispagestyle{empty}",
    `\\pagecolor[HTML]{${color.paper}}`,
    "\\vspace*{\\fill}",
    "\\begin{center}",
    `{\\color[HTML]{${color.accent}}\\Huge\\bfseries ${escapeTex(template.publicationName)}\\par}`,
    "\\vspace{0.6cm}",
    `{\\color[HTML]{${color.ink}}\\Large ${escapeTex(title)}\\par}`,
    "\\vspace{1.2cm}",
    note,
    "\\vspace{1.2cm}",
    `{\\color[HTML]{${color.accent}}\\large\\bfseries Academic supervision\\par}`,
    `\\textbf{${escapeTex(template.supervisorName)}}\\par`,
    `${escapeTex(template.supervisorTitle)}\\par`,
    "\\vspace{0.8cm}",
    `{\\color[HTML]{${color.accent}}\\large\\bfseries Student editors\\par}`,
    template.editors.map(escapeTex).join(" \\textbar\\ "),
    "\\end{center}",
    "\\vspace*{\\fill}",
    "\\nopagecolor",
  ]
    .filter(Boolean)
    .join("\n");
}

function renderStory(story: RenderStory, presentation: string) {
  const titleSize = presentation === "feature" ? "\\Large" : "\\large";
  const summary = renderParagraphs(story.summary);
  const facts = story.keyFacts.slice(0, 4);
  const factBlock = facts.length
    ? `\\begin{quote}\\small\\textbf{Key details}\\begin{itemize}[leftmargin=1.1em,itemsep=2pt,topsep=3pt]${facts
        .map(
          (fact) =>
            `\\item \\textbf{${escapeTex(fact.label)}:} ${escapeTex(fact.value)}`,
        )
        .join("")}\\end{itemize}\\end{quote}`
    : "";
  const references = story.sources
    .map((source) => {
      const href = safeHref(source.url);
      if (!href) return "";
      const date = source.publishedAt
        ? new Date(source.publishedAt).toLocaleDateString("en", {
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          })
        : "Source";
      return `\\noindent\\href{${href}}{${escapeTex(source.name)}, ${escapeTex(date)}}\\par`;
    })
    .filter(Boolean)
    .join("\n");
  const presentationLabel =
    presentation === "feature"
      ? "FEATURE"
      : presentation === "brief"
        ? "IN BRIEF"
        : "REPORT";
  const style = presentation === "brief" ? "\\small " : "";
  const imagePath =
    story.imagePath && isMagazineImagePath(story.imagePath)
      ? story.imagePath
      : null;
  const image = imagePath
    ? `\\begin{center}\\includegraphics[width=0.82\\linewidth,height=${presentation === "feature" ? "4.7cm" : "3cm"},keepaspectratio]{${imagePath}}\\par\\footnotesize ${escapeTex(story.imageCredit || "Editorial illustration")}\\end{center}`
    : "";
  return [
    "\\Needspace{8\\baselineskip}",
    `\\phantomsection\\label{story-${story.id}}`,
    `{\\color{accent}\\scriptsize\\bfseries ${escapeTex(story.section.toLocaleUpperCase())} \\textbar\\ ${presentationLabel}}\\par`,
    "\\vspace{0.2em}",
    `\\subsection*{${titleSize} ${escapeTex(story.headline)}}`,
    image,
    `{\\color{muted}${style}${summary}}`,
    factBlock,
    references
      ? `\\par\\smallskip{\\footnotesize\\textbf{Sources:}\\par${references}}`
      : "",
    "\\par\\smallskip\\noindent\\textcolor{accent}{\\rule{\\linewidth}{0.4pt}}\\par\\smallskip",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function renderMagazineTex(input: {
  title: string;
  template: MagazineTemplate;
  plan: IssuePlan;
  stories: RenderStory[];
  editorNote: string;
  editorNoteApproved: boolean;
}) {
  const templateFile = await readFile(
    join(process.cwd(), "latex/templates/issue.tex"),
    "utf8",
  );
  const storyById = new Map(input.stories.map((story) => [story.id, story]));
  const sections = input.template.sections
    .map((section) => {
      const items = input.plan.items
        .filter((item) => item.section === section.id)
        .sort((left, right) => left.order - right.order);
      if (!items.length) return "";
      const label = escapeTex(section.label);
      const renderedItems = items
        .map((item) => {
          const story = storyById.get(item.storyId);
          return story ? renderStory(story, item.presentation) : "";
        })
        .filter(Boolean)
        .join("\n");
      return [
        "\\thispagestyle{fancy}",
        `\\section*{${label}}`,
        `{\\color{muted}\\small ${escapeTex(sectionDescriptions[section.id])}}\\par`,
        "\\vspace{0.35em}\\textcolor{accent}{\\rule{\\linewidth}{0.6pt}}\\vspace{0.5em}",
        renderedItems,
      ].join("\n");
    })
    .filter(Boolean)
    .join("\n\\clearpage\n");
  const colors = themeColors[input.template.theme];
  const document = [
    `\\hypersetup{pdftitle={${escapeTex(input.title)}},pdfauthor={${escapeTex(input.template.supervisorName)}}}`,
    renderCover(input.template, input.title, input.plan, input.stories),
    renderEditorPage(
      input.editorNote,
      input.editorNoteApproved,
      input.template,
      input.plan,
      input.stories,
    ),
    renderAtAGlance(input.plan, input.stories, input.template.sections),
    sections ||
      "\\emph{No stories have passed the automatic checks for this issue yet.}",
    renderReferences(input.plan, input.stories, input.template.sections),
    renderBackCover(input.title, input.template, input.template.theme),
  ].join("\n\n");
  return templateFile
    .replace(
      "{{COLORS}}",
      [
        `\\definecolor{accent}{HTML}{${colors.accent}}`,
        `\\definecolor{ink}{HTML}{${colors.ink}}`,
        `\\definecolor{muted}{HTML}{${colors.muted}}`,
      ].join("\n"),
    )
    .replace("{{DOCUMENT}}", document);
}
