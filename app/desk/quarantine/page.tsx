import { pagination, type PageParams } from "@/lib/pagination";
import { Pagination } from "@/components/pagination";
import { PageHeading } from "@/components/page-heading";
import {
  QuarantineBoard,
  type QuarantinedStory,
} from "@/components/quarantine-board";
import { Section } from "@/components/ui/section";
import { siteCopy } from "@/content/site";
import { requireEditor } from "@/lib/auth/require-editor";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function QuarantinePage({
  searchParams,
}: {
  searchParams: Promise<PageParams>;
}) {
  const params = await searchParams;
  const paging = pagination(params);
  await requireEditor();
  const admin = createSupabaseAdminClient();
  const { data, error, count } = await admin
    .from("stories")
    .select("id, headline, summary, reject_reason", { count: "exact" })
    .eq("status", "rejected")
    .order("last_updated_at", { ascending: false })
    .order("id")
    .range(paging.from, paging.to);
  if (error) throw new Error("Could not load rejected stories.");
  const stories: QuarantinedStory[] = (data ?? []).map((story) => ({
    id: story.id,
    headline: story.headline,
    summary: story.summary,
    rejectReason: story.reject_reason,
  }));

  return (
    <Section>
      <PageHeading
        eyebrow={siteCopy.desk.quarantineTitle}
        title={siteCopy.desk.quarantineTitle}
        description="Rejected stories stay out of the magazine. Restore one to put it back in the review queue."
      />
      <div className="mt-10">
        <QuarantineBoard stories={stories} />
      </div>
      <Pagination
        path="/desk/quarantine"
        params={params}
        {...paging}
        total={count ?? 0}
      />
    </Section>
  );
}
