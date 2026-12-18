-- Editors may attach a credited source photograph to a story.
alter table public.images
  add column if not exists source_url text;

alter table public.images
  drop constraint if exists images_license_check;

alter table public.images
  add constraint images_license_check check (
    license in ('press_kit', 'wikimedia_cc', 'own', 'source_og_needs_review', 'source_courtesy')
  );
