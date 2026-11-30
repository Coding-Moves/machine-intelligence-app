"use client";

import { RouteErrorView } from "@/components/ui/route-error";

export default function PublicError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <RouteErrorView
      error={error}
      retry={retry}
      title="The magazine page didn’t load."
      description="The page hit a temporary problem. Try loading it again, or return to the magazine home page."
    />
  );
}
