"use client";

import { RouteErrorView } from "@/components/ui/route-error";

export default function DeskError({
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
      title="The newsroom page didn’t load."
      description="Your session is still protected. Try loading this newsroom page again; if the problem continues, share the reference code with the project maintainer."
      returnHref="/desk"
      returnLabel="Return to newsroom"
    />
  );
}
