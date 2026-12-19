import { formatIssueDate } from "@/lib/magazine/issue-cycle";
import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { IssueCard } from "@/components/issue-card";
import { PageHeading } from "@/components/page-heading";
import { Section } from "@/components/ui/section";
import { siteCopy } from "@/content/site";
import { getIssuesPage } from "@/lib/data/issues";
import { pagination, type PageParams } from "@/lib/pagination";
import { Pagination } from "@/components/pagination";

export const metadata: Metadata = {
  title: siteCopy.issues.title,
  description: siteCopy.issues.description,
};

export default async function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<PageParams>;
}) {
  const params = await searchParams;
  const paging = pagination(params);
  const { issues, total } = await getIssuesPage(paging.from, paging.to);

  const latest =
    paging.from === 0 ? issues[0] : (await getIssuesPage(0, 0)).issues[0];
  return (
    <Section className="min-h-[65vh]">
      <PageHeading
        eyebrow={siteCopy.issues.eyebrow}
        title={siteCopy.issues.title}
        description={siteCopy.issues.description}
      />
      <p className="text-muted mt-4 text-sm">
        Last published ·{" "}
        {latest && !latest.isMock
          ? `Issue #${latest.issueNumber ?? "—"} · ${formatIssueDate(latest.date)}`
          : "No published issue yet"}
      </p>
      <div className="mt-12">
        {issues.length ? (
          issues.map((issue) => <IssueCard key={issue.id} issue={issue} />)
        ) : (
          <EmptyState
            title={siteCopy.issues.emptyTitle}
            description={siteCopy.issues.emptyDescription}
          />
        )}
      </div>
      <Pagination path="/issues" params={params} {...paging} total={total} />
    </Section>
  );
}
