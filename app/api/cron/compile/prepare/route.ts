import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { fetchAllPages, fetchRowsByIds } from "@/lib/supabase/batched-query";
import { magazineImageFileName } from "@/lib/magazine/image-file";
import { getCronSecret } from "@/lib/env";
import { hasValidCronBearer } from "@/lib/security/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const requestSchema = z.object({ editionId: z.string().uuid().optional() });

export async function POST(request: Request) {
  let secret: string;
  try {
    secret = getCronSecret();
  } catch {
    return Response.json(
      { ok: false, error: "Cron authentication is not configured." },
      { status: 503 },
    );
  }

  if (!hasValidCronBearer(request.headers.get("authorization"), secret)) {
    return Response.json(
      { ok: false, error: "Unauthorized." },
      { status: 401 },
    );
  }

  let input: z.infer<typeof requestSchema>;
  try {
    input = requestSchema.parse(await request.json());
  } catch {
    return Response.json(
      { ok: false, error: "Invalid compile request." },
      { status: 400 },
    );
  }

  try {
    const admin = createSupabaseAdminClient();
    let query = admin
      .from("editions")
      .select("id, status, tex_path, tex_hash, window_start, created_at")
      .eq("status", "draft");
    if (input.editionId) query = query.eq("id", input.editionId);
    const { data: edition, error } = await query.maybeSingle();
    if (error) throw new Error("Could not load the draft edition.");
    if (!edition) {
      return Response.json({
        ok: true,
        ready: false,
        reason: "No draft issue exists.",
      });
    }
    if (!edition.tex_path) {
      return Response.json({
        ok: true,
        ready: false,
        reason: "The draft has no TeX source yet.",
      });
    }
    if (!edition.tex_hash || !/^[a-f0-9]{64}$/.test(edition.tex_hash)) {
      return Response.json({
        ok: true,
        ready: false,
        reason:
          "Rebuild the draft to record its source fingerprint before compiling.",
      });
    }
    if (edition.tex_path !== `${edition.id}/${edition.tex_hash}.tex`) {
      throw new Error("The draft source path is invalid.");
    }

    const pdfPath = `${edition.id}/${edition.tex_hash}.pdf`;
    const [
      { data: source, error: sourceError },
      { data: upload, error: uploadError },
    ] = await Promise.all([
      admin.storage.from("drafts").createSignedUrl(edition.tex_path, 3600),
      admin.storage
        .from("drafts")
        .createSignedUploadUrl(pdfPath, { upsert: true }),
    ]);
    if (sourceError || !source?.signedUrl) {
      throw new Error("Could not create a temporary source download link.");
    }
    if (uploadError || !upload?.signedUrl) {
      throw new Error("Could not create a temporary PDF upload link.");
    }

    const { data: eligibleStories, error: storiesError } = await fetchAllPages(
      (from, to) =>
        admin
          .from("stories")
          .select("id")
          .in("status", ["ready", "approved"])
          .eq("is_ai_related", true)
          .gte(
            "first_seen_at",
            new Date(
              Math.max(
                Date.parse(edition.window_start ?? edition.created_at),
                Date.now() - 30 * 24 * 60 * 60 * 1000,
              ),
            ).toISOString(),
          )
          .order("id", { ascending: true })
          .range(from, to),
    );
    if (storiesError) throw new Error("Could not find eligible issue stories.");

    const storyIds = (eligibleStories ?? []).map((story) => story.id);
    const { data: images, error: imagesError } = storyIds.length
      ? await fetchRowsByIds(storyIds, (ids, from, to) =>
          admin
            .from("images")
            .select("story_id, storage_path")
            .in("story_id", ids)
            .eq("license", "own")
            .eq("approved", true)
            .or(
              "storage_path.ilike.%.png,storage_path.ilike.%.jpg,storage_path.ilike.%.jpeg",
            )
            .order("id", { ascending: true })
            .range(from, to),
        )
      : { data: [], error: null };
    if (imagesError)
      throw new Error("Could not find approved issue illustrations.");
    const issueImages = await Promise.all(
      (images ?? []).flatMap((image) => {
        const fileName = magazineImageFileName(
          image.story_id,
          image.storage_path,
        );
        if (!image.story_id || !fileName) return [];
        return [
          admin.storage
            .from("drafts")
            .createSignedUrl(image.storage_path, 3600)
            .then(({ data, error }) => {
              if (error || !data?.signedUrl) {
                throw new Error(
                  "Could not create a temporary illustration link.",
                );
              }
              return {
                storyId: image.story_id!,
                fileName,
                url: data.signedUrl,
              };
            }),
        ];
      }),
    );

    return Response.json({
      ok: true,
      ready: true,
      editionId: edition.id,
      texHash: edition.tex_hash,
      sourceUrl: source.signedUrl,
      pdfUploadUrl: upload.signedUrl,
      pdfPath,
      images: issueImages,
    });
  } catch (error) {
    console.error("Could not prepare the draft PDF compile.", error);
    return Response.json(
      { ok: false, error: "Could not prepare the draft PDF compile." },
      { status: 503 },
    );
  }
}
