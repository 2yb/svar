create table if not exists public.project_state_backups (
  project_id uuid primary key references public.construction_projects(id) on delete cascade,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  revision integer not null check (revision > 0),
  updated_by uuid not null references auth.users(id) on delete restrict,
  updated_at timestamptz not null default now()
);

alter table public.project_state_backups enable row level security;
grant select, insert, update, delete on table public.project_state_backups to authenticated;

create policy "Project members can view their saved backup"
  on public.project_state_backups for select to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor', 'viewer']));
create policy "Project editors can create a saved backup"
  on public.project_state_backups for insert to authenticated
  with check (
    updated_by = (select auth.uid())
    and public.has_project_role(project_id, array['owner', 'editor'])
  );
create policy "Project editors can update a saved backup"
  on public.project_state_backups for update to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor']))
  with check (
    updated_by = (select auth.uid())
    and public.has_project_role(project_id, array['owner', 'editor'])
  );
create policy "Project owners can remove a saved backup"
  on public.project_state_backups for delete to authenticated
  using (public.has_project_role(project_id, array['owner']));

create policy "Project editors can remove superseded backup files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'svarp-project-documents'
    and split_part(name, '/', 2) = 'backups'
    and public.can_access_project_storage_object(name, array['owner', 'editor'])
  );

update storage.buckets
set allowed_mime_types = array[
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
where id = 'svarp-project-documents';

create or replace function public.save_project_state_backup(
  target_project_id uuid,
  expected_revision integer,
  backup_payload jsonb
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  saved_revision integer;
begin
  if not public.has_project_role(target_project_id, array['owner', 'editor']) then
    raise exception 'project_access_denied' using errcode = '42501';
  end if;
  if expected_revision < 0
    or backup_payload is null
    or jsonb_typeof(backup_payload) <> 'object'
  then
    raise exception 'invalid_backup' using errcode = '22023';
  end if;
  if expected_revision > 0 and not exists (
    select 1
    from public.project_state_backups
    where project_id = target_project_id
  ) then
    raise exception 'cloud_backup_revision_conflict' using errcode = '40001';
  end if;

  insert into public.project_state_backups as current_backup (
    project_id, payload, revision, updated_by, updated_at
  )
  values (
    target_project_id, backup_payload, 1, (select auth.uid()), now()
  )
  on conflict (project_id) do update
  set payload = excluded.payload,
      revision = current_backup.revision + 1,
      updated_by = excluded.updated_by,
      updated_at = now()
  where current_backup.revision = expected_revision
  returning revision into saved_revision;

  if saved_revision is null then
    raise exception 'cloud_backup_revision_conflict' using errcode = '40001';
  end if;
  return saved_revision;
end;
$$;

revoke all on function public.save_project_state_backup(uuid, integer, jsonb) from public;
grant execute on function public.save_project_state_backup(uuid, integer, jsonb) to authenticated;
