create extension if not exists "pgcrypto";

create table if not exists public.graduates (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  programme text not null check (char_length(programme) between 2 and 180),
  graduation_year integer not null default 2026 check (graduation_year between 2020 and 2100),
  entry_year integer not null default 2023 check (entry_year between 2020 and 2035),
  study_years integer not null default 3 check (study_years between 1 and 7),
  photo_url text not null,
  personal_message text not null check (char_length(personal_message) <= 180),
  social_handle text,
  approval_status text not null default 'pending' check (approval_status in ('pending','approved','rejected')),
  is_featured boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.graduation_memories (
  id uuid primary key default gen_random_uuid(),
  graduate_id uuid references public.graduates(id) on delete set null,
  media_url text not null,
  caption text not null,
  approval_status text not null default 'pending' check (approval_status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.congratulations (
  id uuid primary key default gen_random_uuid(),
  graduate_id uuid references public.graduates(id) on delete set null,
  sender_name text not null check (char_length(sender_name) between 2 and 80),
  message text not null check (char_length(message) between 2 and 500),
  approval_status text not null default 'pending' check (approval_status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.administrators (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','moderator')),
  created_at timestamptz not null default now()
);

create index if not exists graduates_approval_featured_idx on public.graduates (approval_status, is_featured, created_at desc);
create index if not exists graduates_slug_idx on public.graduates (slug);
create index if not exists memories_approval_idx on public.graduation_memories (approval_status, created_at desc);
create index if not exists congratulations_approval_idx on public.congratulations (approval_status, created_at desc);

alter table public.graduates enable row level security;
alter table public.graduation_memories enable row level security;
alter table public.congratulations enable row level security;
alter table public.administrators enable row level security;

create or replace function public.is_administrator()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.administrators where user_id = auth.uid())
$$;

create policy "Approved graduates are public" on public.graduates for select using (approval_status = 'approved');
create policy "Public can submit graduate profiles" on public.graduates for insert with check (approval_status = 'pending');
create policy "Administrators manage graduates" on public.graduates for all using (public.is_administrator()) with check (public.is_administrator());

create policy "Approved memories are public" on public.graduation_memories for select using (approval_status = 'approved');
create policy "Public can submit memories" on public.graduation_memories for insert with check (approval_status = 'pending');
create policy "Administrators manage memories" on public.graduation_memories for all using (public.is_administrator()) with check (public.is_administrator());

create policy "Approved congratulations are public" on public.congratulations for select using (approval_status = 'approved');
create policy "Public can submit congratulations" on public.congratulations for insert with check (approval_status = 'pending');
create policy "Administrators manage congratulations" on public.congratulations for all using (public.is_administrator()) with check (public.is_administrator());

create policy "Administrators can view administrator list" on public.administrators for select using (public.is_administrator());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('graduation-media', 'graduation-media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "Public can view graduation media" on storage.objects for select using (bucket_id = 'graduation-media');
create policy "Public can upload graduation media" on storage.objects for insert with check (bucket_id = 'graduation-media' and (storage.foldername(name))[1] in ('graduates','memories'));
create policy "Administrators can manage graduation media" on storage.objects for all using (bucket_id = 'graduation-media' and public.is_administrator()) with check (bucket_id = 'graduation-media' and public.is_administrator());
