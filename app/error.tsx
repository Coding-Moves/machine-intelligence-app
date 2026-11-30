"use client";

import { RouteErrorView } from "@/components/ui/route-error";

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <main>
      <RouteErrorView error={error} retry={retry} />
    </main>
  );
}
