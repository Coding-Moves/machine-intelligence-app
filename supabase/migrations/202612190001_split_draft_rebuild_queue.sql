-- A running rebuild may have read an older snapshot. Keep a queued follow-up
-- while allowing only one worker to run at a time.
drop index if exists public.runs_one_pending_draft_rebuild_idx;

create unique index if not exists runs_one_queued_draft_rebuild_idx
  on public.runs (kind)
  where kind = 'draft_rebuild' and finished_at is null
    and details->>'state' = 'queued';

create unique index if not exists runs_one_running_draft_rebuild_idx
  on public.runs (kind)
  where kind = 'draft_rebuild' and finished_at is null
    and details->>'state' = 'running';
