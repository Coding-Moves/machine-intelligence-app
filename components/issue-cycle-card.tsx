import { formatIssueDate, issueCycleDates } from "@/lib/magazine/issue-cycle";

export function IssueCycleCard({
  last,
  currentNumber,
  windowStart,
  storyCount,
}: {
  last: { number: number | null; publishedAt: string | null } | null;
  currentNumber: number;
  windowStart: string;
  storyCount: number;
}) {
  const { earliest, daysRemaining } = issueCycleDates(windowStart);
  return (
    <section className="border-line mb-8 rounded-lg border bg-white p-5 sm:p-7">
      <h2 className="font-serif text-2xl tracking-tight">Issue cycle</h2>
      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted">Last published</dt>
          <dd className="mt-1 font-medium">
            {last
              ? `${formatIssueDate(last.publishedAt)} · Issue #${last.number ?? "—"}`
              : "Not published yet"}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Current issue</dt>
          <dd className="mt-1 font-medium">
            Issue #{currentNumber} · Collecting since{" "}
            {formatIssueDate(windowStart)}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Earliest publish date</dt>
          <dd className="mt-1 font-medium">
            {formatIssueDate(earliest)} ·{" "}
            {daysRemaining
              ? `${daysRemaining} day${daysRemaining === 1 ? "" : "s"} remaining`
              : "Cycle complete"}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Stories collected</dt>
          <dd className="mt-1 font-medium">{storyCount}</dd>
        </div>
      </dl>
    </section>
  );
}
