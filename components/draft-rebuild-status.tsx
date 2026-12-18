"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type State = "queued" | "running" | "complete" | "failed" | null;

export function DraftRebuildStatus({ initialState }: { initialState: State }) {
  const [state, setState] = useState(initialState);
  const router = useRouter();
  useEffect(() => {
    if (state !== "queued" && state !== "running") return;
    const timer = window.setInterval(async () => {
      try {
        const response = await fetch("/api/desk/status", { cache: "no-store" });
        if (!response.ok) return;
        const result = (await response.json()) as { state: State };
        setState(result.state);
        if (result.state === "complete" || result.state === "failed")
          router.refresh();
      } catch {
        // A temporary connection failure can be retried on the next poll.
      }
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [state, router]);
  if (!state) return null;
  const text = {
    queued: "Magazine rebuild queued.",
    running: "Magazine rebuild is running.",
    complete: "The magazine rebuild finished.",
    failed: "The magazine rebuild did not finish. Please retry.",
  }[state];
  return (
    <p
      role="status"
      className="border-line mb-5 rounded-lg border bg-white px-4 py-3 text-sm"
    >
      {text}
    </p>
  );
}
