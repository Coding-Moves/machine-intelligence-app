-- Preserve the measured page count for a validated, approved upload.
-- A draft rebuild or changed TeX invalidates that upload.
create or replace function public.clear_stale_draft_pdf_page_count()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'draft'
     and (new.final_pdf_source = 'uploaded' or old.final_pdf_source = 'uploaded')
     and (new.tex_hash is distinct from old.tex_hash or new.pdf_path is null) then
    new.final_pdf_source := 'generated';
    new.pdf_path := null;
    new.pdf_tex_hash := null;
    new.pdf_page_count := null;
  end if;

  if new.final_pdf_source = 'uploaded'
     and new.pdf_path ~ (
       '^' || new.id::text ||
       '/approved-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]pdf$'
     ) then
    return new;
  end if;

  if new.tex_hash is distinct from old.tex_hash
     or new.pdf_path is null
     or new.pdf_tex_hash is null then
    new.pdf_page_count := null;
  end if;
  return new;
end;
$$;

-- Require an editor to choose a real title for the current draft.
update public.editions
set title = null
where status = 'draft' and title = 'Living Draft';
