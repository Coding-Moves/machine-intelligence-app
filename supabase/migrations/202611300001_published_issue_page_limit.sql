alter table public.editions
  add column if not exists pdf_page_count integer
  check (pdf_page_count is null or pdf_page_count > 0);

create or replace function public.clear_stale_draft_pdf_page_count()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.tex_hash is distinct from old.tex_hash
     or new.pdf_path is null
     or new.pdf_tex_hash is null then
    new.pdf_page_count := null;
  end if;
  return new;
end;
$$;

revoke all on function public.clear_stale_draft_pdf_page_count()
  from public, anon, authenticated;

drop trigger if exists editions_clear_stale_draft_pdf_page_count
  on public.editions;
create trigger editions_clear_stale_draft_pdf_page_count
  before update on public.editions
  for each row execute function public.clear_stale_draft_pdf_page_count();

create or replace function public.enforce_published_issue_page_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_needs_check boolean := false;
begin
  if new.status <> 'published' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_needs_check := true;
  else
    v_needs_check := old.status is distinct from 'published'
      or new.pdf_path is distinct from old.pdf_path
      or new.pdf_tex_hash is distinct from old.pdf_tex_hash
      or new.pdf_page_count is distinct from old.pdf_page_count;
  end if;

  if not v_needs_check then
    return new;
  end if;

  if new.pdf_page_count is null then
    raise exception 'Measure the current PDF before publishing this issue.';
  end if;

  if new.pdf_page_count > 25 then
    raise exception 'The published magazine may contain at most 25 pages; this PDF has % pages.',
      new.pdf_page_count;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_published_issue_page_limit()
  from public, anon, authenticated;

drop trigger if exists editions_enforce_published_issue_page_limit
  on public.editions;
create trigger editions_enforce_published_issue_page_limit
  before insert or update on public.editions
  for each row execute function public.enforce_published_issue_page_limit();
