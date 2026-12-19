-- The database counterpart of ISSUE_CYCLE_DAYS in publication-readiness.ts.
create or replace function public.issue_cycle_days()
returns integer language sql immutable as $$ select 14 $$;

alter table public.editions
  add column if not exists issue_number integer,
  alter column title drop not null;

with numbered as (
  select id, row_number() over (order by published_at asc nulls last, created_at, id)::integer as n
  from public.editions where status = 'published'
)
update public.editions as edition set issue_number = numbered.n
from numbered where edition.id = numbered.id and edition.issue_number is null;

update public.editions
set issue_number = (select coalesce(max(issue_number), 0) + 1 from public.editions where status = 'published'),
    publish_not_before = greatest(coalesce(publish_not_before, created_at),
      coalesce(window_start, created_at) + make_interval(days => public.issue_cycle_days()))
where status = 'draft';

alter table public.stories add column if not exists archived_reason text;
alter table public.stories drop constraint if exists stories_status_check;
alter table public.stories add constraint stories_status_check
  check (status in ('candidate', 'ready', 'approved', 'rejected', 'published', 'archived'));

create or replace function public.publish_draft_edition(p_edition_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_edition public.editions%rowtype;
  v_plan_items jsonb;
  v_story_ids uuid[];
  v_issue_start timestamptz;
  v_ready_count integer;
  v_updated_count integer;
  v_published_slug text;
  v_next_draft_id uuid;
  v_published_at timestamptz := now();
  v_next_number integer;
  v_latest_ingest_ok boolean;
  v_scanned_source_ids jsonb;
  v_current_source_ids jsonb;
begin
  select *
    into v_edition
    from public.editions
    where id = p_edition_id
      and status = 'draft'
    for update;

  if not found then
    raise exception 'This issue is no longer the current draft.';
  end if;

  if greatest(
       coalesce(v_edition.publish_not_before, v_edition.created_at),
       coalesce(v_edition.window_start, v_edition.created_at) + make_interval(days => public.issue_cycle_days())
     ) > v_published_at then
    raise exception 'Each issue covers a fortnight. Wait until the fourteen-day cycle ends.';
  end if;

  if nullif(trim(v_edition.title), '') is null then
    raise exception 'Set the issue title in the template before publishing.';
  end if;

  if v_edition.editor_note_approved is distinct from true
     or length(trim(coalesce(v_edition.editor_note, ''))) < 40 then
    raise exception 'An editor must review and approve the editor note.';
  end if;

  if v_edition.pdf_path is distinct from (
       v_edition.id::text || '/' || v_edition.tex_hash || '.pdf'
     )
     or v_edition.tex_hash is null
     or v_edition.pdf_tex_hash is distinct from v_edition.tex_hash
     or not exists (
       select 1
         from storage.objects as storage_object
         where storage_object.bucket_id = 'drafts'
           and storage_object.name = v_edition.id::text || '/' || v_edition.tex_hash || '.pdf'
     ) then
    raise exception 'Compile the current draft PDF before publishing.';
  end if;

  v_issue_start := greatest(
    coalesce(v_edition.window_start, v_edition.created_at),
    now() - interval '30 days'
  );
  select coalesce(jsonb_agg(source.id::text order by source.id), '[]'::jsonb)
    into v_current_source_ids
    from public.sources as source
    where source.active is true
      and source.trusted is true;

  select ingest_run.ok, ingest_run.details -> 'scannedTrustedSourceIds'
    into v_latest_ingest_ok, v_scanned_source_ids
    from public.runs as ingest_run
    where ingest_run.kind = 'ingest'
      and ingest_run.started_at >= v_issue_start
    order by ingest_run.started_at desc, ingest_run.id desc
    limit 1;

  if v_latest_ingest_ok is distinct from true
     or v_scanned_source_ids is distinct from v_current_source_ids then
    raise exception 'Wait for one successful pass across the current trusted source list.';
  end if;

  v_plan_items := v_edition.layout #> '{plan,items}';
  if v_edition.layout #>> '{plan,provider}' is distinct from 'gemini'
     or v_edition.layout #> '{plan,warning}' is distinct from 'null'::jsonb then
    raise exception 'Gemini must produce a valid complete magazine layout before publishing.';
  end if;
  if jsonb_typeof(v_plan_items) is distinct from 'array' then
    raise exception 'A valid complete magazine layout is required.';
  end if;
  if jsonb_array_length(v_plan_items) = 0 then
    raise exception 'At least one automatically eligible story is required for a complete issue.';
  end if;

  if exists (
    select 1
      from jsonb_array_elements(v_plan_items) as item(value)
      where coalesce(item.value ->> 'storyId', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise exception 'Rebuild the issue; its story plan is invalid.';
  end if;

  select array_agg((item.value ->> 'storyId')::uuid)
    into v_story_ids
    from jsonb_array_elements(v_plan_items) as item(value);

  if cardinality(v_story_ids) <> (
    select count(distinct story_id)
      from unnest(v_story_ids) as selected(story_id)
  ) then
    raise exception 'Rebuild the issue; its plan contains duplicate stories.';
  end if;

  if exists (
    select 1
      from unnest(v_story_ids) as selected(story_id)
      left join public.stories as story on story.id = selected.story_id
      where story.id is null
         or story.status not in ('ready', 'approved')
         or story.is_ai_related is distinct from true
         or story.first_seen_at < v_issue_start
         or coalesce(story.verification ->> 'failed', 'true') <> 'false'
         or not exists (
           select 1
             from public.articles as article
             join public.sources as trusted_source on trusted_source.id = article.source_id
             where article.story_id = story.id
               and trusted_source.trusted is true
         )
  ) then
    raise exception 'Every story must pass the automatic scope, evidence, and trusted-source checks.';
  end if;

  select count(*)
    into v_ready_count
    from public.stories as story
    where story.status in ('ready', 'approved')
      and story.is_ai_related is true
      and story.first_seen_at >= v_issue_start;

  if cardinality(v_story_ids) <> v_ready_count then
    raise exception 'Rebuild the issue to include every automatically eligible story from this coverage window.';
  end if;

  if exists (
    select 1
      from public.stories as story
      where story.status = 'candidate'
        and story.needs_reprocess is true
        and story.first_seen_at >= v_issue_start
  ) then
    raise exception 'Wait for the automatic AI checks to finish for all new stories.';
  end if;

  update public.stories as story
    set status = 'published',
        edition_id = v_edition.id
    where story.id = any(v_story_ids)
      and story.status in ('ready', 'approved')
      and story.is_ai_related is true
      and story.first_seen_at >= v_issue_start;
  get diagnostics v_updated_count = row_count;
  if v_updated_count <> cardinality(v_story_ids) then
    raise exception 'A story changed during publication. Reload the draft and try again.';
  end if;

  v_published_slug := 'issue-'
    || to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM-DD')
    || '-'
    || left(replace(v_edition.id::text, '-', ''), 8);

  update public.editions
    set status = 'published',
        slug = v_published_slug,
        published_at = v_published_at
    where id = v_edition.id
      and status = 'draft';

  -- Preserve all unselected stories for the archive. They cannot enter the
  -- next issue, whose collection window begins at the publication instant.
  update public.stories
    set status = 'archived',
        archived_reason = 'Previous issue window closed',
        needs_reprocess = false
    where status in ('candidate', 'ready', 'approved')
      and first_seen_at < v_published_at;

  -- Rebuilds belong to the single current draft. Illustration generation is
  -- story-based, with no separate persisted request queue in this schema.
  update public.runs
    set finished_at = v_published_at,
        ok = false,
        details = details || '{"state":"cancelled","message":"Previous issue window closed"}'::jsonb
    where kind = 'draft_rebuild' and finished_at is null;

  select coalesce(max(issue_number), 0) + 1
    into v_next_number
    from public.editions;

  insert into public.editions (
    slug, title, status, issue_number, window_start, publish_not_before,
    layout, editor_note, editor_note_approved
  ) values (
    'current-draft', null, 'draft', v_next_number, v_published_at,
    v_published_at + make_interval(days => public.issue_cycle_days()),
    jsonb_build_object('template',
      coalesce(v_edition.layout -> 'template', '{}'::jsonb)
      || '{"editorNoteTitle":"","editorNoteSubtitle":""}'::jsonb),
    null, false
  ) returning id into v_next_draft_id;

  return v_next_draft_id;
end;
$$;

revoke all on function public.publish_draft_edition(uuid) from public, anon, authenticated;
grant execute on function public.publish_draft_edition(uuid) to service_role;
