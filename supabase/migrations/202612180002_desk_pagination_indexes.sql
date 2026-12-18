-- Support ordered desk pages and section filters.
create index if not exists stories_desk_section_score_idx
  on public.stories (section, final_score desc nulls last, id)
  where status in ('candidate', 'ready', 'approved');
create index if not exists editions_created_id_idx on public.editions (created_at desc, id);
