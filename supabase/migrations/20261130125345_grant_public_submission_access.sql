grant usage on schema public to anon, authenticated;

grant select, insert on table
  public.graduates,
  public.graduation_memories,
  public.congratulations
to anon, authenticated;

alter table public.graduation_memories
  add constraint graduation_memories_caption_length_check
  check (char_length(btrim(caption)) between 2 and 500)
  not valid;

drop policy if exists "Public can submit graduate profiles" on public.graduates;

create policy "Public can submit graduate profiles"
  on public.graduates
  for insert
  to anon, authenticated
  with check (approval_status = 'pending' and is_featured = false);

drop policy if exists "Public can upload graduation media" on storage.objects;

create policy "Public can upload graduation media"
  on storage.objects
  for insert
  to anon, authenticated
  with check (
    bucket_id = 'graduation-media'
    and name ~ '^(graduates|memories|congratulations)/[0-9a-f-]{36}\.webp$'
  );
