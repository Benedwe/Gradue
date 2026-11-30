alter table public.congratulations
  add column if not exists photo_path text;

alter table public.congratulations
  add constraint congratulations_photo_path_format_check
  check (
    photo_path is null
    or photo_path ~ '^congratulations/[0-9a-f-]{36}\.webp$'
  );

drop policy if exists "Public can upload graduation media" on storage.objects;

create policy "Public can upload graduation media"
  on storage.objects
  for insert
  to anon, authenticated
  with check (
    bucket_id = 'graduation-media'
    and (
      (storage.foldername(name))[1] in ('graduates', 'memories')
      or name ~ '^congratulations/[0-9a-f-]{36}\.webp$'
    )
  );
