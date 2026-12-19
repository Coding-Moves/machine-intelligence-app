"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import {
  prepareFinalPdfUploadAction,
  publishDraftAction,
} from "@/app/desk/actions";
import { canConfirmPublish } from "@/lib/magazine/publish-confirmation";
import { Button } from "@/components/ui/button";

export function PublishIssueDialog({
  editionId,
  issueNumber,
  ready,
  uploadReady,
}: {
  editionId: string;
  issueNumber: number;
  ready: boolean;
  uploadReady: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    if (!file) return;
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.delete("finalPdf");
    setError("");
    startTransition(async () => {
      try {
        const upload = await prepareFinalPdfUploadAction(editionId);
        const response = await fetch(upload.signedUrl, {
          method: "PUT",
          body: file,
          headers: { "Content-Type": "application/pdf" },
        });
        if (!response.ok)
          throw new Error("The PDF upload failed. Please try again.");
        data.set("uploadedPdfPath", upload.path);
        await publishDraftAction(data);
      } catch (cause) {
        setError(
          cause instanceof Error ? cause.message : "Publication failed.",
        );
      }
    });
  }
  return (
    <>
      <Button
        type="button"
        disabled={!ready && !uploadReady}
        onClick={() => dialog.current?.showModal()}
      >
        Publish issue
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="publish-dialog-title"
        aria-describedby="publish-dialog-description"
        onClose={() => {
          setTyped("");
          setFile(null);
          setError("");
        }}
        className="border-line text-ink m-auto w-[min(92vw,520px)] rounded-xl border bg-white p-6 shadow-xl backdrop:bg-black/50"
      >
        <h2 id="publish-dialog-title" className="font-serif text-2xl">
          Publish Issue #{issueNumber} now?
        </h2>
        <p
          id="publish-dialog-description"
          className="text-muted mt-3 text-sm leading-6"
        >
          This marks the issue as final, makes the PDF public, and starts Issue
          #{issueNumber + 1} from today. News already covered will not be
          reused. This cannot be undone.
        </p>
        <form
          action={publishDraftAction}
          onSubmit={submit}
          className="mt-5 space-y-4"
        >
          <input type="hidden" name="editionId" value={editionId} />
          {uploadReady ? (
            <label className="block text-sm font-medium">
              Use a final approved PDF instead of the generated one (optional)
              <input
                type="file"
                name="finalPdf"
                accept="application/pdf,.pdf"
                onChange={(event) => {
                  const chosen = event.target.files?.[0] ?? null;
                  if (
                    chosen &&
                    (chosen.type !== "application/pdf" ||
                      chosen.size > 25 * 1024 * 1024)
                  ) {
                    setError("Choose a PDF of at most 25 MB.");
                    event.target.value = "";
                    setFile(null);
                  } else {
                    setError("");
                    setFile(chosen);
                  }
                }}
                className="mt-2 block w-full text-sm"
              />
              <span className="text-muted mt-1 block text-xs">
                Maximum 25 MB and 25 pages.
              </span>
            </label>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-red-800">
              {error}
            </p>
          ) : null}
          <label className="block text-sm font-medium">
            Type PUBLISH to confirm
            <input
              name="confirmation"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              className="border-line bg-paper mt-2 min-h-11 w-full rounded border px-3"
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              disabled={
                pending || !canConfirmPublish(typed, file ? uploadReady : ready)
              }
              busy={pending}
              busyLabel="Publishing issue…"
            >
              Confirm publication
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
