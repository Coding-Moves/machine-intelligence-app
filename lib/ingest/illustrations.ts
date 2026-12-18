import "server-only";

import { randomUUID } from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import { getServerEnv } from "@/lib/env";
import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decodeGeminiIllustration } from "@/lib/ingest/illustration-image";
import {
  createIllustrationClientConfig,
  createIllustrationRequest,
} from "@/lib/ingest/illustration-request";

const IMAGE_MODEL = "gemini-nano-banana-2.1";
const MAX_ILLUSTRATIONS_PER_RUN = 2;

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;

function cleanError(error: unknown) {
  return (error instanceof Error ? error.message : "Image generation failed.")
    .replace(/[\r\n]+/g, " ")
    .slice(0, 250);
}

async function createIllustration(
  ai: GoogleGenAI,
  admin: AdminClient,
  story: { id: string; headline: string; summary: string },
) {
  const interaction = await ai.interactions.create({
    model: IMAGE_MODEL,
    ...createIllustrationRequest(story),
  });
  const bytes = decodeGeminiIllustration(interaction.output_image);

  const storagePath = `${story.id}/${randomUUID()}.jpg`;
  const { error: uploadError } = await admin.storage
    .from("drafts")
    .upload(storagePath, bytes, {
      contentType: "image/jpeg",
      cacheControl: "31536000",
      upsert: false,
    });
  if (uploadError)
    throw new Error("Could not store the generated illustration.");

  const { error: insertError } = await admin.from("images").insert({
    story_id: story.id,
    storage_path: storagePath,
    credit: "Illustration: AI-generated",
    license: "own",
    approved: true,
  });
  if (insertError) {
    await admin.storage.from("drafts").remove([storagePath]);
    throw new Error("Could not save the generated illustration record.");
  }
}

export async function generateMissingStoryIllustrations(
  admin: AdminClient,
  canStart: () => boolean = () => true,
  limit = MAX_ILLUSTRATIONS_PER_RUN,
) {
  const { GEMINI_API_KEY } = getServerEnv();
  if (!GEMINI_API_KEY) {
    return { generatedImages: 0, imageWarning: null, remaining: 0 };
  }

  const batchSize = Math.max(1, Math.min(MAX_ILLUSTRATIONS_PER_RUN, limit));
  const waiting: { id: string; headline: string; summary: string }[] = [];
  const pageSize = 100;
  let offset = 0;
  let scanComplete = false;
  while (waiting.length <= batchSize && canStart()) {
    const { data: candidates, error } = await admin
      .from("stories")
      .select("id, headline, summary")
      .in("status", ["ready", "approved"])
      .eq("is_ai_related", true)
      .not("summary", "is", null)
      .order("final_score", { ascending: false, nullsFirst: false })
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) {
      return {
        generatedImages: 0,
        imageWarning: "Could not find stories waiting for illustrations.",
        remaining: 1,
      };
    }
    if (!candidates?.length) {
      scanComplete = true;
      break;
    }
    const { data: existing, error: imageError } = await admin
      .from("images")
      .select("story_id")
      .in(
        "story_id",
        candidates.map((story) => story.id),
      )
      .in("license", ["own", "source_courtesy"]);
    if (imageError) {
      return {
        generatedImages: 0,
        imageWarning: "Could not check existing illustrations.",
        remaining: 1,
      };
    }
    const withImages = new Set((existing ?? []).map((image) => image.story_id));
    for (const story of candidates) {
      if (!withImages.has(story.id) && story.summary) {
        waiting.push({
          id: story.id,
          headline: story.headline,
          summary: story.summary,
        });
        if (waiting.length > batchSize) break;
      }
    }
    offset += candidates.length;
    if (candidates.length < pageSize) {
      scanComplete = true;
      break;
    }
  }

  const ai = new GoogleGenAI(createIllustrationClientConfig(GEMINI_API_KEY));
  let generatedImages = 0;
  const warnings: string[] = [];
  for (const story of waiting.slice(0, batchSize)) {
    if (!canStart()) break;
    try {
      await createIllustration(ai, admin, story);
      generatedImages += 1;
    } catch (error) {
      warnings.push(cleanError(error));
    }
  }
  return {
    generatedImages,
    remaining: Math.max(waiting.length - generatedImages, scanComplete ? 0 : 1),
    imageWarning: warnings.length
      ? `${warnings.length} illustration task(s) will be retried later: ${warnings.join("; ")}`
      : null,
  };
}
