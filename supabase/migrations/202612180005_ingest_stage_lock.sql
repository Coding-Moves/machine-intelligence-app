-- A single stage may run at a time. Expired runs are released by the worker.
create unique index if not exists runs_one_active_ingest_stage_idx
  on public.runs (kind)
  where kind = 'ingest_stage' and finished_at is null;
