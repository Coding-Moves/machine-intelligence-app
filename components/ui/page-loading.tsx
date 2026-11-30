export function PageLoading({ area }: { area: "magazine" | "newsroom" }) {
  const label =
    area === "newsroom" ? "Loading the newsroom" : "Loading the magazine";

  return (
    <section
      aria-busy="true"
      aria-label={label}
      className="bg-paper min-h-[65vh] px-5 py-12 sm:px-8 sm:py-16"
    >
      <div className="mx-auto max-w-5xl">
        <p role="status" className="text-leaf-dark text-sm font-medium">
          {label}…
        </p>
        <div
          aria-hidden="true"
          className="border-line mt-6 animate-pulse rounded-xl border bg-white p-6 sm:p-9"
        >
          <div className="bg-mist h-3 w-28 rounded" />
          <div className="bg-mist mt-5 h-10 max-w-xl rounded sm:h-12" />
          <div className="bg-mist mt-4 h-4 max-w-2xl rounded" />
          <div className="bg-mist mt-2 h-4 max-w-xl rounded" />
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="bg-mist h-24 rounded" />
            <div className="bg-mist h-24 rounded" />
            <div className="bg-mist h-24 rounded" />
          </div>
        </div>
      </div>
    </section>
  );
}
