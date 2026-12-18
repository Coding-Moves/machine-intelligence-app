-- Allow a single outstanding desk rebuild request at a time.
create unique index if not exists runs_one_pending_draft_rebuild_idx
  on public.runs (kind)
  where kind = 'draft_rebuild' and finished_at is null;
