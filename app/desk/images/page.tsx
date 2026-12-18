import { approveSourcePhotoAction, setImageApproval } from "@/app/desk/actions";
import Image from "next/image";
import { pagination, type PageParams } from "@/lib/pagination";
import { Pagination } from "@/components/pagination";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Section } from "@/components/ui/section";
import { requireEditor } from "@/lib/auth/require-editor";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { siteCopy } from "@/content/site";

export const dynamic = "force-dynamic";

export default async function ImagesPage({
  searchParams,
}: {
  searchParams: Promise<PageParams>;
}) {
  const params = await searchParams;
  const paging = pagination(params);
  await requireEditor();
  const admin = createSupabaseAdminClient();
  const {
    data: rows,
    error,
    count,
  } = await admin
    .from("images")
    .select(
      "id, story_id, storage_path, credit, license, approved, created_at",
      {
        count: "exact",
      },
    )
    .in("license", ["own", "source_courtesy"])
    .order("created_at", { ascending: false })
    .order("id")
    .range(paging.from, paging.to);
  if (error) throw new Error("Could not load magazine illustrations.");

  const storyIds = [
    ...new Set(
      (rows ?? [])
        .map((image) => image.story_id)
        .filter((id): id is string => id !== null),
    ),
  ];
  const { data: stories, error: storyError } = storyIds.length
    ? await admin
        .from("stories")
        .select("id, headline, status")
        .in("id", storyIds)
    : { data: [], error: null };
  if (storyError) throw new Error("Could not load illustration story details.");
  const storyById = new Map((stories ?? []).map((story) => [story.id, story]));

  const { data: signedImages, error: signedImagesError } = rows?.length
    ? await admin.storage.from("drafts").createSignedUrls(
        rows.map((image) => image.storage_path),
        3600,
      )
    : { data: [], error: null };
  if (signedImagesError)
    throw new Error("Could not sign illustration previews.");
  const imageByPath = new Map(
    (rows ?? []).map((image) => [image.storage_path, image]),
  );
  const visible = (signedImages ?? []).flatMap((signed) => {
    if (!signed.path || !signed.signedUrl || signed.error) return [];
    const image = imageByPath.get(signed.path);
    return image ? [{ ...image, url: signed.signedUrl }] : [];
  });

  const { data: photoArticles, error: photoArticlesError } = await admin
    .from("articles")
    .select("id, title, url, og_image_url, source_id")
    .not("story_id", "is", null)
    .not("og_image_url", "is", null)
    .order("fetched_at", { ascending: false })
    .limit(20);
  if (photoArticlesError)
    throw new Error("Could not load source photo candidates.");
  const sourceIds = [
    ...new Set((photoArticles ?? []).map((article) => article.source_id)),
  ];
  const { data: photoSources, error: photoSourcesError } = sourceIds.length
    ? await admin
        .from("sources")
        .select("id, name, trusted")
        .in("id", sourceIds)
    : { data: [], error: null };
  if (photoSourcesError) throw new Error("Could not load photo sources.");
  const sourceById = new Map(
    (photoSources ?? []).map((source) => [source.id, source]),
  );

  return (
    <Section>
      <PageHeading
        eyebrow={siteCopy.desk.imagesTitle}
        title={siteCopy.desk.imagesTitle}
        description="Gemini creates original illustrations for eligible stories. They enter the magazine automatically and are clearly labeled as illustrations, not real news photographs. Editors can exclude any image."
      />
      <p className="text-muted mt-4 max-w-3xl text-sm leading-6">
        The ingest job generates up to two illustrations per run for the
        highest-priority eligible stories that do not have one yet. Generated
        art is an illustration, not a documentary photo. Publisher preview
        images are not copied because a trusted news source does not
        automatically grant image reuse rights.
      </p>
      <div className="mt-10 space-y-4">
        <h2 className="font-serif text-2xl">Source photo review</h2>
        <p className="text-muted max-w-3xl text-sm leading-6">
          Open the original article and photo. If you have permission to reuse
          that exact photo and have checked the people pictured, save it as a
          JPEG or PNG and upload it here. Approved photos replace the AI
          illustration in the next draft, with the source credited.
        </p>
        {(photoArticles ?? [])
          .filter((article) => sourceById.get(article.source_id)?.trusted)
          .map((article) => (
            <article
              key={article.id}
              className="border-line space-y-3 rounded-xl border bg-white p-5"
            >
              <h3 className="font-serif text-lg">{article.title}</h3>
              <p className="text-muted text-sm">
                {sourceById.get(article.source_id)?.name}
              </p>
              <div className="flex flex-wrap gap-4 text-sm underline">
                <a href={article.url} target="_blank" rel="noreferrer">
                  Open article
                </a>
                <a
                  href={article.og_image_url ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open source photo
                </a>
              </div>
              <form action={approveSourcePhotoAction} className="space-y-3">
                <input type="hidden" name="articleId" value={article.id} />
                <label className="block text-sm">
                  Photo file, JPEG or PNG up to 800 KB
                  <input
                    required
                    name="photo"
                    type="file"
                    accept="image/jpeg,image/png"
                    className="mt-2 block text-sm"
                  />
                </label>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    required
                    type="checkbox"
                    name="rights"
                    value="confirmed"
                  />
                  I have permission to reuse this photo and have reviewed the
                  people pictured.
                </label>
                <Button type="submit" busyLabel="Saving photo…">
                  Approve source photo
                </Button>
              </form>
            </article>
          ))}
        {!photoArticles?.length && (
          <p className="text-muted text-sm">No source photo candidates yet.</p>
        )}
      </div>
      <div className="mt-10">
        {!visible.length ? (
          <EmptyState
            title="No generated illustrations yet"
            description="The next scheduled ingest run will create illustrations for eligible AI stories. They will appear here for editorial review."
          />
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {visible.map((image) => {
              const story = image.story_id
                ? storyById.get(image.story_id)
                : null;
              return (
                <article
                  key={image.id}
                  className="border-line overflow-hidden rounded-xl border bg-white"
                >
                  <Image
                    src={image.url}
                    alt={
                      story
                        ? `Editorial image for ${story.headline}`
                        : "AI-generated editorial illustration"
                    }
                    width={960}
                    height={540}
                    loading="lazy"
                    unoptimized
                    className="bg-paper aspect-video w-full object-cover"
                  />
                  <div className="space-y-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-wide uppercase">
                        {image.approved
                          ? "Included in issue"
                          : "Excluded from issue"}
                      </span>
                      <span className="text-muted text-xs">
                        {new Date(image.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <h2 className="font-serif text-xl leading-tight">
                      {story?.headline ?? "Story no longer available"}
                    </h2>
                    <p className="text-muted text-xs">{image.credit}</p>
                    {story ? (
                      <p className="text-muted text-xs">
                        Story status: {story.status}
                      </p>
                    ) : null}
                    <form action={setImageApproval}>
                      <input type="hidden" name="imageId" value={image.id} />
                      <input
                        type="hidden"
                        name="approved"
                        value={image.approved ? "false" : "true"}
                      />
                      <Button
                        type="submit"
                        variant={image.approved ? "secondary" : "primary"}
                        className="min-h-10 px-4 text-xs"
                        busyLabel="Updating illustration…"
                      >
                        {image.approved
                          ? "Exclude image"
                          : "Include image in issue"}
                      </Button>
                    </form>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
      <Pagination
        path="/desk/images"
        params={params}
        {...paging}
        total={count ?? 0}
      />
    </Section>
  );
}
