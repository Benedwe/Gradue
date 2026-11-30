alter table public.graduates
  alter column approval_status set default 'approved';

alter table public.graduation_memories
  alter column approval_status set default 'approved';

alter table public.congratulations
  alter column approval_status set default 'approved';

drop policy if exists "Public can submit graduate profiles" on public.graduates;
create policy "Public can submit graduate profiles"
  on public.graduates
  for insert
  to anon, authenticated
  with check (approval_status = 'approved' and is_featured = false);

drop policy if exists "Public can submit memories" on public.graduation_memories;
create policy "Public can submit memories"
  on public.graduation_memories
  for insert
  to anon, authenticated
  with check (approval_status = 'approved');

drop policy if exists "Public can submit congratulations" on public.congratulations;
create policy "Public can submit congratulations"
  on public.congratulations
  for insert
  to anon, authenticated
  with check (approval_status = 'approved');
