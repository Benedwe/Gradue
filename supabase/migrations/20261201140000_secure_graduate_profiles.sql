create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'moderator')),
  created_at timestamptz not null default now()
);

create table if not exists public.auth_usernames (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  created_at timestamptz not null default now()
);
alter table public.auth_usernames enable row level security;
revoke all on public.auth_usernames from public, anon, authenticated;
grant select, insert, delete on public.auth_usernames to service_role;

create table if not exists public.username_auth_rate_limits (
  ip_hash text not null,
  action text not null,
  username_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists username_auth_rate_limits_ip_action_created_idx
  on public.username_auth_rate_limits (ip_hash, action, created_at desc);
create index if not exists username_auth_rate_limits_username_action_created_idx
  on public.username_auth_rate_limits (username_hash, action, created_at desc);
alter table public.username_auth_rate_limits enable row level security;
revoke all on public.username_auth_rate_limits from public, anon, authenticated;
grant select, insert, delete on public.username_auth_rate_limits to service_role;

create or replace function public.consume_username_auth_rate_limit(
  request_ip_hash text,
  request_action text,
  request_username_hash text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  recent_ip_requests integer;
  recent_username_requests integer;
begin
  if auth.role() is distinct from 'service_role'
     or request_ip_hash is null
     or request_username_hash is null
     or request_ip_hash !~ '^[0-9a-f]{64}$'
     or request_username_hash !~ '^[0-9a-f]{64}$'
     or request_action not in ('sign_up', 'sign_in', 'password_reset') then
    raise exception 'Invalid rate limit request' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext(request_ip_hash), hashtext(request_action));
  perform pg_advisory_xact_lock(hashtext(request_username_hash), hashtext(request_action));
  delete from public.username_auth_rate_limits
  where created_at < now() - interval '24 hours';
  select count(*) into recent_ip_requests
  from public.username_auth_rate_limits
  where ip_hash = request_ip_hash
    and action = request_action
    and created_at > now() - interval '1 hour';

  select count(*) into recent_username_requests
  from public.username_auth_rate_limits
  where username_hash = request_username_hash
    and action = request_action
    and created_at > now() - interval '1 hour';

  if recent_ip_requests >= 20 or recent_username_requests >= 5 then
    return false;
  end if;

  insert into public.username_auth_rate_limits (ip_hash, action, username_hash)
  values (request_ip_hash, request_action, request_username_hash);
  return true;
end;
$$;
revoke all on function public.consume_username_auth_rate_limit(text, text, text) from public, anon, authenticated;
grant execute on function public.consume_username_auth_rate_limit(text, text, text) to service_role;

alter table public.user_roles enable row level security;
revoke all on public.user_roles from anon, authenticated;
grant select on public.user_roles to authenticated;

insert into public.user_roles (user_id, role)
select user_id, case when role = 'admin' then 'owner' else 'moderator' end
from public.administrators
on conflict (user_id) do update set role = excluded.role;

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.user_roles where user_id = auth.uid()
$$;

create or replace function public.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('owner', 'moderator'), false)
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = 'owner', false)
$$;

revoke all on function public.current_user_role() from public, anon;
revoke all on function public.is_moderator() from public, anon;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_moderator() to authenticated;
grant execute on function public.is_owner() to authenticated;

create or replace function public.has_registered_username()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.auth_usernames where user_id = auth.uid())
$$;
revoke all on function public.has_registered_username() from public, anon;
grant execute on function public.has_registered_username() to authenticated;

drop policy if exists "Users can view their own role" on public.user_roles;
create policy "Users can view their own role"
  on public.user_roles for select to authenticated
  using (user_id = auth.uid());

create or replace function public.set_moderator_role(target_user_id uuid, enabled boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_owner() then
    raise exception 'Only an owner can manage moderator roles' using errcode = '42501';
  end if;

  if target_user_id is null or exists (
    select 1 from public.user_roles where user_id = target_user_id and role = 'owner'
  ) then
    raise exception 'The target account cannot be changed' using errcode = '22023';
  end if;

  if enabled then
    insert into public.user_roles (user_id, role)
    values (target_user_id, 'moderator')
    on conflict (user_id) do update set role = 'moderator'
    where public.user_roles.role = 'moderator';
  else
    delete from public.user_roles
    where user_id = target_user_id and role = 'moderator';
  end if;
end;
$$;

revoke all on function public.set_moderator_role(uuid, boolean) from public, anon;
grant execute on function public.set_moderator_role(uuid, boolean) to authenticated;

create or replace function public.set_moderator_username(target_username text, enabled boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target_user_id uuid;
begin
  if auth.uid() is null or not public.is_owner() then
    raise exception 'Only an owner can manage moderator roles' using errcode = '42501';
  end if;

  select user_id into target_user_id
  from public.auth_usernames
  where username = lower(btrim(target_username));

  if target_user_id is null then
    raise exception 'No account exists for that username' using errcode = '22023';
  end if;

  perform public.set_moderator_role(target_user_id, enabled);
end;
$$;
revoke all on function public.set_moderator_username(text, boolean) from public, anon;
grant execute on function public.set_moderator_username(text, boolean) to authenticated;

alter table public.graduates
  add column if not exists owner_id uuid references auth.users(id) on delete set null,
  add column if not exists public_photo_consent boolean not null default false,
  add column if not exists public_photo_consent_at timestamptz,
  add column if not exists photo_storage_path text;
alter table public.graduation_memories
  add column if not exists submitted_by uuid references auth.users(id) on delete set null;
alter table public.congratulations
  add column if not exists submitted_by uuid references auth.users(id) on delete set null;
alter table public.congratulations
  drop constraint if exists congratulations_photo_path_format_check;
alter table public.congratulations
  add constraint congratulations_photo_path_format_check
  check (
    photo_path is null
    or photo_path ~ '^congratulations/[0-9a-f-]{36}\.webp$'
    or photo_path ~ '^congratulations/[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'
  );

alter table public.graduates
  drop constraint if exists graduates_approval_status_check;
alter table public.graduates
  add constraint graduates_approval_status_check
  check (approval_status in ('pending', 'approved', 'rejected', 'removed'));

alter table public.graduates
  drop constraint if exists graduates_photo_storage_path_check;
alter table public.graduates
  add constraint graduates_photo_storage_path_check
  check (
    photo_storage_path is null
    or photo_storage_path ~ '^graduates/[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'
  );

create unique index if not exists graduates_owner_id_unique_idx
  on public.graduates (owner_id)
  where owner_id is not null;

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('graduate', 'memory', 'congratulation')),
  target_id uuid not null,
  reason text not null check (char_length(btrim(reason)) between 5 and 500),
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);

alter table public.content_reports enable row level security;
revoke all on public.content_reports from anon, authenticated;
grant insert on public.content_reports to authenticated;
grant select, update on public.content_reports to authenticated;

create policy "Users submit their own reports"
  on public.content_reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open' and public.has_registered_username());
create policy "Moderators review content reports"
  on public.content_reports for select to authenticated
  using (public.is_moderator());
create policy "Moderators update content reports"
  on public.content_reports for update to authenticated
  using (public.is_moderator()) with check (public.is_moderator());

create or replace function public.protect_report_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.reporter_id is distinct from old.reporter_id
     or new.target_type is distinct from old.target_type
     or new.target_id is distinct from old.target_id
     or new.reason is distinct from old.reason
     or new.created_at is distinct from old.created_at then
    raise exception 'Report details cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.protect_report_updates() from public, anon, authenticated;
create trigger protect_report_updates
  before update on public.content_reports
  for each row execute function public.protect_report_updates();

create table if not exists public.moderation_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  entity_type text not null,
  entity_id uuid not null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.moderation_audit_logs enable row level security;
revoke all on public.moderation_audit_logs from anon, authenticated;
grant select on public.moderation_audit_logs to authenticated;
create policy "Moderators read moderation audit logs"
  on public.moderation_audit_logs for select to authenticated
  using (public.is_moderator());

create table if not exists public.event_settings (
  setting_key text primary key check (setting_key = 'ceremony'),
  event_title text not null check (char_length(btrim(event_title)) between 3 and 120),
  ceremony_at timestamptz not null,
  hologram_wall_enabled boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.event_settings enable row level security;
revoke all on public.event_settings from anon, authenticated;
grant select on public.event_settings to anon, authenticated;
grant update on public.event_settings to authenticated;
insert into public.event_settings (setting_key, event_title, ceremony_at, hologram_wall_enabled)
values ('ceremony', '19th Graduation Ceremony', '2026-12-10 21:00:00+00', true)
on conflict (setting_key) do nothing;
create policy "Event settings are public"
  on public.event_settings for select to anon, authenticated using (true);
create policy "Owners manage event settings"
  on public.event_settings for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

create or replace function public.audit_event_settings_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_owner() then
    raise exception 'Only the owner can change event settings' using errcode = '42501';
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.audit_event_settings_change() from public, anon, authenticated;
create trigger audit_event_settings_change
  before update on public.event_settings
  for each row execute function public.audit_event_settings_change();

create table if not exists public.profile_rate_limit_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  created_at timestamptz not null default now()
);
create index if not exists profile_rate_limit_events_created_idx
  on public.profile_rate_limit_events (created_at);
create index if not exists profile_rate_limit_events_user_type_created_idx
  on public.profile_rate_limit_events (user_id, event_type, created_at desc);
alter table public.profile_rate_limit_events enable row level security;
revoke all on public.profile_rate_limit_events from public, anon, authenticated;

create or replace function public.enforce_profile_submission_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  event_user_id uuid;
  limit_count integer;
begin
  if auth.uid() is null and coalesce(auth.role(), 'postgres') not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_table_name = 'graduates' then
    event_user_id := new.owner_id;
    limit_count := 1;
  elsif tg_table_name = 'content_reports' then
    event_user_id := new.reporter_id;
    limit_count := 5;
  else
    event_user_id := new.submitted_by;
    limit_count := 5;
  end if;

  if event_user_id is null or event_user_id <> auth.uid() then
    raise exception 'A signed-in account is required' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext(event_user_id::text), hashtext(tg_table_name));
  delete from public.profile_rate_limit_events
  where created_at < now() - interval '24 hours';

  if (
    select count(*) from public.profile_rate_limit_events
    where user_id = event_user_id
      and event_type = tg_table_name
      and created_at > now() - interval '1 hour'
  ) >= limit_count then
    raise exception 'Submission limit reached. Please try again later.' using errcode = 'P0001';
  end if;

  insert into public.profile_rate_limit_events (user_id, event_type)
  values (event_user_id, tg_table_name);
  return new;
end;
$$;

revoke all on function public.enforce_profile_submission_rate_limit() from public, anon, authenticated;
create trigger graduates_submission_rate_limit
  before insert on public.graduates
  for each row execute function public.enforce_profile_submission_rate_limit();
create trigger reports_submission_rate_limit
  before insert on public.content_reports
  for each row execute function public.enforce_profile_submission_rate_limit();
create trigger memories_submission_rate_limit
  before insert on public.graduation_memories
  for each row execute function public.enforce_profile_submission_rate_limit();
create trigger congratulations_submission_rate_limit
  before insert on public.congratulations
  for each row execute function public.enforce_profile_submission_rate_limit();

create or replace function public.audit_graduate_moderation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.approval_status is distinct from old.approval_status
     or new.is_featured is distinct from old.is_featured then
    insert into public.moderation_audit_logs (actor_id, entity_type, entity_id, action, details)
    values (
      auth.uid(),
      'graduate',
      new.id,
      case
        when new.approval_status = 'removed' then 'profile_removed'
        when old.approval_status = 'removed' and new.approval_status = 'approved' then 'profile_restored'
        when new.is_featured is distinct from old.is_featured then 'featured_status_changed'
        else 'profile_status_changed'
      end,
      jsonb_build_object(
        'old_status', old.approval_status,
        'new_status', new.approval_status,
        'old_featured', old.is_featured,
        'new_featured', new.is_featured
      )
    );
  end if;
  return new;
end;
$$;
revoke all on function public.audit_graduate_moderation() from public, anon, authenticated;
create trigger graduates_moderation_audit
  after update on public.graduates
  for each row execute function public.audit_graduate_moderation();

create or replace function public.audit_removed_class_content()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.approval_status is distinct from old.approval_status
     or to_jsonb(new)->'caption' is distinct from to_jsonb(old)->'caption'
     or to_jsonb(new)->'sender_name' is distinct from to_jsonb(old)->'sender_name'
     or to_jsonb(new)->'message' is distinct from to_jsonb(old)->'message' then
    insert into public.moderation_audit_logs (actor_id, entity_type, entity_id, action, details)
    values (
      auth.uid(),
      tg_table_name,
      new.id,
      case
        when new.approval_status is distinct from old.approval_status and new.approval_status = 'rejected' then 'content_removed'
        when new.approval_status is distinct from old.approval_status then 'content_status_changed'
        else 'content_edited'
      end,
      jsonb_build_object(
        'old_status', old.approval_status,
        'new_status', new.approval_status,
        'old_caption', to_jsonb(old)->'caption',
        'new_caption', to_jsonb(new)->'caption',
        'old_sender_name', to_jsonb(old)->'sender_name',
        'new_sender_name', to_jsonb(new)->'sender_name',
        'old_message', to_jsonb(old)->'message',
        'new_message', to_jsonb(new)->'message'
      )
    );
  end if;
  return new;
end;
$$;
revoke all on function public.audit_removed_class_content() from public, anon, authenticated;
create trigger graduation_memories_moderation_audit
  after update on public.graduation_memories
  for each row execute function public.audit_removed_class_content();
create trigger congratulations_moderation_audit
  after update on public.congratulations
  for each row execute function public.audit_removed_class_content();

create or replace function public.validate_content_report_target()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.target_type = 'graduate' and not exists (
    select 1 from public.graduates where id = new.target_id and approval_status = 'approved'
  ) then
    raise exception 'The graduate profile is not available for reporting' using errcode = '22023';
  elsif new.target_type = 'memory' and not exists (
    select 1 from public.graduation_memories where id = new.target_id and approval_status = 'approved'
  ) then
    raise exception 'The memory is not available for reporting' using errcode = '22023';
  elsif new.target_type = 'congratulation' and not exists (
    select 1 from public.congratulations where id = new.target_id and approval_status = 'approved'
  ) then
    raise exception 'The congratulations message is not available for reporting' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function public.validate_content_report_target() from public, anon, authenticated;
create trigger validate_content_report_target
  before insert on public.content_reports
  for each row execute function public.validate_content_report_target();

create or replace function public.protect_graduate_profile_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.owner_id is distinct from old.owner_id
     or new.public_photo_consent is distinct from old.public_photo_consent
     or new.public_photo_consent_at is distinct from old.public_photo_consent_at then
    raise exception 'Profile ownership and consent records cannot be changed' using errcode = '42501';
  end if;

  if not public.is_moderator() and (
    new.approval_status is distinct from old.approval_status
    or new.is_featured is distinct from old.is_featured
  ) then
    raise exception 'Only moderators can change profile visibility or featured status' using errcode = '42501';
  end if;

  if new.photo_storage_path is distinct from old.photo_storage_path
     and new.photo_storage_path is not null
     and split_part(new.photo_storage_path, '/', 2) <> auth.uid()::text
     and not public.is_moderator() then
    raise exception 'You can only use photos uploaded to your own profile folder' using errcode = '42501';
  end if;

  if not public.is_moderator() and (
    new.id is distinct from old.id
    or new.slug is distinct from old.slug
    or new.entry_year is distinct from old.entry_year
    or new.study_years is distinct from old.study_years
    or new.graduation_year is distinct from old.graduation_year
    or new.registration_number is distinct from old.registration_number
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'Graduates can edit only their profile details and portrait' using errcode = '42501';
  end if;

  return new;
end;
$$;
revoke all on function public.protect_graduate_profile_updates() from public, anon, authenticated;
create trigger protect_graduate_profile_updates
  before update on public.graduates
  for each row execute function public.protect_graduate_profile_updates();

create or replace function public.validate_graduate_portrait()
returns trigger
language plpgsql
security definer
set search_path = public, storage
as $$
begin
  if new.owner_id is null then
    return new;
  end if;

  if new.photo_url is distinct from new.photo_storage_path
     or new.photo_storage_path is null
     or not exists (
       select 1
       from storage.objects
       where bucket_id = 'graduation-media'
         and name = new.photo_storage_path
         and owner_id = new.owner_id::text
     ) then
    raise exception 'A valid uploaded portrait is required' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.validate_graduate_portrait() from public, anon, authenticated;
create trigger validate_graduate_portrait
  before insert or update of photo_url, photo_storage_path on public.graduates
  for each row execute function public.validate_graduate_portrait();

drop policy if exists "Approved graduates are public" on public.graduates;
drop policy if exists "Public can submit graduate profiles" on public.graduates;
drop policy if exists "Administrators manage graduates" on public.graduates;
drop policy if exists "Graduate owners read their profiles" on public.graduates;
drop policy if exists "Moderators manage graduates" on public.graduates;
create policy "Approved graduates are public"
  on public.graduates for select to anon, authenticated
  using (approval_status = 'approved');
create policy "Graduate owners read their profiles"
  on public.graduates for select to authenticated
  using (owner_id = auth.uid());
create policy "Moderators read all graduate profiles"
  on public.graduates for select to authenticated
  using (public.is_moderator());
create policy "Authenticated graduates publish their own profiles"
  on public.graduates for insert to authenticated
  with check (
    owner_id = auth.uid()
    and approval_status = 'approved'
    and is_featured = false
    and public_photo_consent
    and public.has_registered_username()
    and public_photo_consent_at is not null
    and photo_storage_path is not null
    and split_part(photo_storage_path, '/', 2) = auth.uid()::text
  );
create policy "Owners and moderators update graduate profiles"
  on public.graduates for update to authenticated
  using (owner_id = auth.uid() or public.is_moderator())
  with check (owner_id = auth.uid() or public.is_moderator());
grant update on public.graduates to authenticated;
revoke insert on public.graduates from anon;

drop policy if exists "Administrators manage memories" on public.graduation_memories;
drop policy if exists "Public can submit memories" on public.graduation_memories;
create policy "Authenticated users submit memories"
  on public.graduation_memories for insert to authenticated
  with check (submitted_by = auth.uid() and approval_status = 'approved' and public.has_registered_username());
create policy "Moderators manage memories"
  on public.graduation_memories for all to authenticated
  using (public.is_moderator()) with check (public.is_moderator());
drop policy if exists "Administrators manage congratulations" on public.congratulations;
drop policy if exists "Public can submit congratulations" on public.congratulations;
create policy "Authenticated users submit congratulations"
  on public.congratulations for insert to authenticated
  with check (submitted_by = auth.uid() and approval_status = 'approved' and public.has_registered_username());
create policy "Moderators manage congratulations"
  on public.congratulations for all to authenticated
  using (public.is_moderator()) with check (public.is_moderator());
grant update, delete on public.graduation_memories, public.congratulations to authenticated;

drop policy if exists "Administrators can view administrator list" on public.administrators;
revoke all on public.administrators from anon, authenticated;

drop policy if exists "Administrators can manage graduation media" on storage.objects;
drop policy if exists "Public can upload graduation media" on storage.objects;
create policy "Authenticated users upload graduate portraits"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'graduation-media'
    and public.has_registered_username()
    and name ~ ('^graduates/' || auth.uid()::text || '/[0-9a-f-]{36}\.webp$')
  );
create policy "Graduate owners remove their own portraits"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'graduation-media'
    and public.has_registered_username()
    and name ~ ('^graduates/' || auth.uid()::text || '/[0-9a-f-]{36}\.webp$')
  );
create policy "Moderators manage graduation media"
  on storage.objects for all to authenticated
  using (bucket_id = 'graduation-media' and public.is_moderator())
  with check (bucket_id = 'graduation-media' and public.is_moderator());
create policy "Authenticated users upload class content media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'graduation-media'
    and public.has_registered_username()
    and (
      name ~ ('^memories/' || auth.uid()::text || '/[0-9a-f-]{36}\.webp$')
      or name ~ ('^congratulations/' || auth.uid()::text || '/[0-9a-f-]{36}\.webp$')
    )
  );
create policy "Users remove their own class content media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'graduation-media'
    and public.has_registered_username()
    and (
      name ~ ('^memories/' || auth.uid()::text || '/[0-9a-f-]{36}\.webp$')
      or name ~ ('^congratulations/' || auth.uid()::text || '/[0-9a-f-]{36}\.webp$')
    )
  );

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'graduates'
     ) then
    alter publication supabase_realtime add table public.graduates;
  end if;
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'event_settings'
     ) then
    alter publication supabase_realtime add table public.event_settings;
  end if;
end;
$$;
