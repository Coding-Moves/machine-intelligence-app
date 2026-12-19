"use client";

import { useRef, useState } from "react";
import { publishDraftAction } from "@/app/desk/actions";
import { Button } from "@/components/ui/button";

export function canConfirmPublish(typed: string, ready: boolean) {
  return ready && typed === "PUBLISH";
}

export function PublishIssueDialog({
  editionId,
  issueNumber,
  ready,
}: {
  editionId: string;
  issueNumber: number;
  ready: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState("");
  return (
    <>
      <Button type="button" disabled={!ready} onClick={() => dialog.current?.showModal()}>
        Publish issue
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="publish-dialog-title"
        aria-describedby="publish-dialog-description"
        onClose={() => setTyped("")}
        className="border-line m-auto w-[min(92vw,520px)] rounded-xl border bg-white p-6 text-ink shadow-xl backdrop:bg-black/50"
      >
        <h2 id="publish-dialog-title" className="font-serif text-2xl">
          Publish Issue #{issueNumber} now?
        </h2>
        <p id="publish-dialog-description" className="text-muted mt-3 text-sm leading-6">
          This marks the issue as final, makes the PDF public, and starts Issue #{issueNumber + 1} from today. News already covered will not be reused. This cannot be undone.
        </p>
        <form action={publishDraftAction} className="mt-5 space-y-4">
          <input type="hidden" name="editionId" value={editionId} />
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
            <Button type="submit" disabled={!canConfirmPublish(typed, ready)} busyLabel="Publishing issue…">
              Confirm publication
            </Button>
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
