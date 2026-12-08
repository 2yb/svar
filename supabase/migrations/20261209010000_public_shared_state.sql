create table if not exists public.shared_project_state (
  id text primary key check (id = 'global'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  revision integer not null check (revision > 0),
  updated_at timestamptz not null default now()
);

alter table public.shared_project_state enable row level security;
revoke all on public.shared_project_state from public, anon, authenticated;
grant select on public.shared_project_state to anon, authenticated;

drop policy if exists "Anyone can read the shared project state"
  on public.shared_project_state;
create policy "Anyone can read the shared project state"
  on public.shared_project_state for select to anon, authenticated
  using (true);

create or replace function public.save_shared_project_state(
  expected_revision integer,
  new_payload jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved_revision integer;
begin
  if expected_revision < 0
    or new_payload is null
    or jsonb_typeof(new_payload) <> 'object'
  then
    raise exception 'invalid_shared_state' using errcode = '22023';
  end if;

  insert into public.shared_project_state as current_state (
    id, payload, revision, updated_at
  )
  values ('global', new_payload, 1, now())
  on conflict (id) do update
  set payload = excluded.payload,
      revision = current_state.revision + 1,
      updated_at = now()
  where current_state.revision = expected_revision
  returning revision into saved_revision;

  if saved_revision is null then
    raise exception 'shared_state_revision_conflict' using errcode = '40001';
  end if;

  return saved_revision;
end;
$$;

revoke all on function public.save_shared_project_state(integer, jsonb) from public;
grant execute on function public.save_shared_project_state(integer, jsonb)
  to anon, authenticated;

insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
values (
  'svar-shared-files',
  'svar-shared-files',
  true,
  20971520,
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
    'image/bmp',
    'image/tiff',
    'image/heic',
    'image/heif',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do update
set name = excluded.name,
    public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can read shared project files"
  on storage.objects;
create policy "Anyone can read shared project files"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'svar-shared-files');

drop policy if exists "Anyone can upload shared project files"
  on storage.objects;
create policy "Anyone can upload shared project files"
  on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'svar-shared-files');

drop policy if exists "Anyone can replace shared project files"
  on storage.objects;
create policy "Anyone can replace shared project files"
  on storage.objects for update to anon, authenticated
  using (bucket_id = 'svar-shared-files')
  with check (bucket_id = 'svar-shared-files');

drop policy if exists "Anyone can delete shared project files"
  on storage.objects;
create policy "Anyone can delete shared project files"
  on storage.objects for delete to anon, authenticated
  using (bucket_id = 'svar-shared-files');

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'shared_project_state'
    )
  then
    alter publication supabase_realtime add table public.shared_project_state;
  end if;
end;
$$;
