"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";

export function RouteErrorView({
  error,
  retry,
  title = "We couldn’t load this page.",
  description = "A temporary problem interrupted the page. Try again; if it keeps happening, share the reference code with the project maintainer.",
  returnHref = "/",
  returnLabel = "Return to magazine",
}: {
  error: unknown;
  retry: () => void;
  title?: string;
  description?: string;
  returnHref?: string;
  returnLabel?: string;
}) {
  const [retrying, setRetrying] = useState(false);
  const digest =
    error &&
    typeof error === "object" &&
    "digest" in error &&
    typeof error.digest === "string"
      ? error.digest
      : null;

  function handleRetry() {
    setRetrying(true);
    retry();
    window.setTimeout(() => setRetrying(false), 1500);
  }

  return (
    <div className="bg-paper min-h-[65vh] px-5 py-16 sm:px-8 sm:py-24">
      <section
        className="border-line mx-auto max-w-2xl rounded-xl border bg-white p-6 shadow-sm sm:p-9"
        role="alert"
      >
        <Eyebrow>Temporary error</Eyebrow>
        <h1 className="mt-5 text-4xl leading-tight tracking-tight sm:text-5xl">
          {title}
        </h1>
        <p className="text-muted mt-5 max-w-xl text-sm leading-7 sm:text-base">
          {description}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button
            onClick={handleRetry}
            busy={retrying}
            busyLabel="Trying again…"
          >
            Try again
          </Button>
          <Button href={returnHref} variant="secondary">
            {returnLabel}
          </Button>
        </div>
        {digest ? (
          <p className="border-line text-muted mt-6 border-t pt-4 text-xs">
            Reference code: <code>{digest}</code>
          </p>
        ) : null}
      </section>
    </div>
  );
}
