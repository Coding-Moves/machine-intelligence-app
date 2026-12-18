-- Optional editorial subheading for newly generated stories.
alter table public.stories add column if not exists deck text;
