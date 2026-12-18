import { pagination, type PageParams } from "@/lib/pagination";
import { Pagination } from "@/components/pagination";
import { PageHeading } from "@/components/page-heading";
import { StoryBoard, type StoryReview } from "@/components/story-board";
import { Section } from "@/components/ui/section";
import { siteCopy } from "@/content/site";
import { requireEditor } from "@/lib/auth/require-editor";
import { calculateScoreBreakdown } from "@/lib/ingest/scoring";
import { getDraftEdition } from "@/lib/magazine/build";
import { fetchRowsByIds } from "@/lib/supabase/batched-query";
import {
  defaultMagazineTemplate,
  readMagazineTemplate,
} from "@/lib/magazine/template";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function StoriesPage({
  searchParams,
}: {
  searchParams: Promise<PageParams>;
}) {
  await requireEditor();
  const params = await searchParams;
  const paging = pagination(params);
  const queryText =
    typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const section =
    (["pakistan", "global", "research", "industry"] as const).find(
      (value) => value === params.section,
    ) ?? "";
  const status =
    (["candidate", "ready", "approved"] as const).find(
      (value) => value === params.status,
    ) ?? "";
  const admin = createSupabaseAdminClient();
  let query = admin
    .from("stories")
    .select(
      "id, headline, summary, section, status, final_score, reject_reason, verification, is_ai_related, ai_importance, ai_pakistan_relevance, editorial_reason, first_seen_at",
      { count: "exact" },
    )
    .in("status", status ? [status] : ["candidate", "ready", "approved"]);
  if (section) query = query.eq("section", section);
  if (queryText) query = query.ilike("headline", "%" + queryText + "%");
  const {
    data: rows,
    error,
    count,
  } = await query
    .order("final_score", { ascending: false, nullsFirst: false })
    .order("id", { ascending: true })
    .range(paging.from, paging.to);
  if (error) {
    console.error("Could not load stories for review.", error);
    throw new Error("Could not load stories for review.");
  }

  const storyIds = (rows ?? []).map((story) => story.id);
  const { data: articles, error: articleError } = storyIds.length
    ? await fetchRowsByIds(storyIds, (ids, from, to) =>
        admin
          .from("articles")
          .select("id, story_id, source_id, url")
          .in("story_id", ids)
          .order("id", { ascending: true })
          .range(from, to),
      )
    : { data: [], error: null };
  if (articleError) {
    console.error(
      "Could not load story source links for review.",
      articleError,
    );
    throw new Error("Could not load story sources.");
  }
  const sourceIds = [
    ...new Set((articles ?? []).map((article) => article.source_id)),
  ];
  const { data: sources, error: sourceError } = sourceIds.length
    ? await fetchRowsByIds(sourceIds, (ids, from, to) =>
        admin
          .from("sources")
          .select("id, name, trust_weight")
          .in("id", ids)
          .eq("trusted", true)
          .order("id", { ascending: true })
          .range(from, to),
      )
    : { data: [], error: null };
  if (sourceError) {
    console.error("Could not load trusted story source names.", sourceError);
    throw new Error("Could not load story source names.");
  }
  const sourceNames = new Map(
    (sources ?? []).map((source) => [
      source.id,
      { name: source.name, trustWeight: Number(source.trust_weight) },
    ]),
  );
  const articlesByStory = new Map<string, StoryReview["sources"]>();
  for (const article of articles ?? []) {
    if (!article.story_id) continue;
    const source = sourceNames.get(article.source_id);
    if (!source) continue;
    const values = articlesByStory.get(article.story_id) ?? [];
    values.push({
      id: article.id,
      sourceId: article.source_id,
      name: source.name,
      trustWeight: source.trustWeight,
      url: article.url,
    });
    articlesByStory.set(article.story_id, values);
  }

  const { data: images, error: imageError } = storyIds.length
    ? await fetchRowsByIds(storyIds, (ids, from, to) =>
        admin
          .from("images")
          .select("id, story_id, storage_path, approved, credit")
          .in("story_id", ids)
          .eq("license", "own")
          .order("created_at", { ascending: false })
          .order("id", { ascending: true })
          .range(from, to),
      )
    : { data: [], error: null };
  if (imageError) {
    console.error("Could not load story illustrations.", imageError);
    throw new Error("Could not load story illustrations.");
  }
  const imageByStory = new Map<
    string,
    { url: string; approved: boolean; credit: string }
  >();
  const imageByPath = new Map(
    (images ?? []).map((image) => [image.storage_path, image]),
  );
  const { data: signedImages, error: signedImagesError } = images?.length
    ? await admin.storage.from("drafts").createSignedUrls(
        images.map((image) => image.storage_path),
        3600,
      )
    : { data: [], error: null };
  if (signedImagesError) throw new Error("Could not sign story illustrations.");
  for (const signed of signedImages ?? []) {
    if (!signed.path || !signed.signedUrl || signed.error) continue;
    const image = imageByPath.get(signed.path);
    if (!image?.story_id || imageByStory.has(image.story_id)) continue;
    imageByStory.set(image.story_id, {
      url: signed.signedUrl,
      approved: image.approved,
      credit: image.credit,
    });
  }

  const stories: StoryReview[] = (rows ?? []).map((story) => ({
    id: story.id,
    headline: story.headline,
    summary: story.summary,
    section: story.section,
    status: story.status,
    isAiRelated: story.is_ai_related,
    finalScore: story.final_score,
    editorialReason: story.editorial_reason,
    scoreBreakdown:
      story.ai_importance !== null && story.ai_pakistan_relevance !== null
        ? calculateScoreBreakdown({
            importance: story.ai_importance,
            pakistanRelevance: story.ai_pakistan_relevance,
            distinctSources: new Set(
              articlesByStory.get(story.id)?.map((source) => source.sourceId) ??
                [],
            ).size,
            firstSeenAt: story.first_seen_at,
            trustWeights: [
              ...new Map(
                (articlesByStory.get(story.id) ?? []).map((source) => [
                  source.sourceId,
                  source.trustWeight,
                ]),
              ).values(),
            ],
          })
        : null,
    rejectReason: story.reject_reason,
    verification: story.verification,
    sources: articlesByStory.get(story.id) ?? [],
    image: imageByStory.get(story.id) ?? null,
  }));
  const draft = await getDraftEdition();
  const template = draft
    ? readMagazineTemplate(draft.layout)
    : defaultMagazineTemplate;

  return (
    <Section>
      <PageHeading
        eyebrow={siteCopy.desk.storiesTitle}
        title={siteCopy.desk.storiesTitle}
        description="Stories are checked automatically against the publication scope, trusted sources, and numeric claims. Eligible stories enter the draft without individual approval; editors can reject a story or edit its text."
      />
      <form className="mt-6 flex flex-wrap gap-3" method="get">
        <input
          name="q"
          defaultValue={queryText}
          placeholder="Search headlines"
          className="border-line rounded border px-3 py-2"
        />
        <select
          name="section"
          defaultValue={section}
          aria-label="Section"
          className="border-line rounded border px-3"
        >
          <option value="">All sections</option>
          {["pakistan", "global", "research", "industry"].map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select
          name="status"
          defaultValue={status}
          aria-label="Status"
          className="border-line rounded border px-3"
        >
          <option value="">All statuses</option>
          {["candidate", "ready", "approved"].map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <button className="bg-ink rounded px-4 py-2 text-white">Filter</button>
      </form>
      <div className="mt-10">
        <StoryBoard stories={stories} sections={template.sections} />
      </div>
      <Pagination
        path="/desk/stories"
        params={params}
        {...paging}
        total={count ?? 0}
      />
    </Section>
  );
}
