import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { rebuildMagazineDraft } from "@/lib/magazine/build";
import { dispatchDraftCompile } from "@/lib/magazine/compile-dispatch";

const STALE_AFTER_MS = 10 * 60 * 1000;

export async function queueDraftRebuild(options?: {
  preserveEditorNote?: boolean;
}) {
  const admin = createSupabaseAdminClient();
  const { error: staleError } = await admin
    .from("runs")
    .update({
      finished_at: new Date().toISOString(),
      ok: false,
      details: { state: "failed", message: "The previous rebuild expired." },
    })
    .eq("kind", "draft_rebuild")
    .is("finished_at", null)
    .lt("started_at", new Date(Date.now() - STALE_AFTER_MS).toISOString());
  if (staleError) throw new Error("Could not check the rebuild queue.");
  const { error } = await admin.from("runs").insert({
    kind: "draft_rebuild",
    details: {
      state: "queued",
      preserveEditorNote: options?.preserveEditorNote ?? false,
    },
  });
  // Another request may already have queued or started the same work.
  if (error && error.code !== "23505")
    throw new Error("Could not queue the rebuild.");
  if (error?.code === "23505" && options?.preserveEditorNote) {
    const { error: updateError } = await admin
      .from("runs")
      .update({ details: { state: "queued", preserveEditorNote: true } })
      .eq("kind", "draft_rebuild")
      .is("finished_at", null)
      .eq("details->>state", "queued");
    if (updateError) throw new Error("Could not update the queued rebuild.");
  }
}

export async function processQueuedDraftRebuild(dispatch: boolean) {
  const admin = createSupabaseAdminClient();
  const { data: queued, error: lookupError } = await admin
    .from("runs")
    .select("id, details")
    .eq("kind", "draft_rebuild")
    .is("finished_at", null)
    .eq("details->>state", "queued")
    .maybeSingle();
  if (lookupError) throw new Error("Could not read the rebuild queue.");
  if (!queued) return;
  const details = queued.details;
  const preserveEditorNote = !!(
    details &&
    typeof details === "object" &&
    !Array.isArray(details) &&
    details.preserveEditorNote === true
  );
  const { data: claimed, error: claimError } = await admin
    .from("runs")
    .update({ details: { state: "running", preserveEditorNote } })
    .eq("id", queued.id)
    .eq("details->>state", "queued")
    .select("id")
    .maybeSingle();
  if (claimError) throw new Error("Could not start the rebuild.");
  if (!claimed) return;
  try {
    const draft = await rebuildMagazineDraft({ preserveEditorNote });
    if (dispatch) await dispatchDraftCompile(draft.editionId);
    const { error } = await admin
      .from("runs")
      .update({
        finished_at: new Date().toISOString(),
        ok: true,
        details: {
          state: "complete",
          editionId: draft.editionId,
          warning: draft.warning,
        },
      })
      .eq("id", queued.id);
    if (error) throw new Error("Could not record the rebuild result.");
  } catch {
    await admin
      .from("runs")
      .update({
        finished_at: new Date().toISOString(),
        ok: false,
        details: {
          state: "failed",
          message: "The rebuild could not finish. Please retry.",
        },
      })
      .eq("id", queued.id);
  }
}

export async function getDraftRebuildStatus() {
  const { data, error } = await createSupabaseAdminClient()
    .from("runs")
    .select("details, started_at")
    .eq("kind", "draft_rebuild")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Could not read rebuild status.");
  if (!data) return null;
  const details = data.details;
  const state =
    details && typeof details === "object" && !Array.isArray(details)
      ? details.state
      : null;
  if (
    state !== "queued" &&
    state !== "running" &&
    state !== "complete" &&
    state !== "failed"
  )
    return null;
  if (
    (state === "queued" || state === "running") &&
    Date.now() - Date.parse(data.started_at) > STALE_AFTER_MS
  )
    return "failed";
  return state;
}
