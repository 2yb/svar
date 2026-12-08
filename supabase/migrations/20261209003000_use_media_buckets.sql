insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'material-media',
    'material-media',
    false,
    10485760,
    array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/bmp', 'image/tiff', 'image/heic', 'image/heif']
  ),
  (
    'house-documents',
    'house-documents',
    false,
    20971520,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/bmp', 'image/tiff', 'image/heic', 'image/heif', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
  ),
  (
    'receipts',
    'receipts',
    false,
    20971520,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/bmp', 'image/tiff', 'image/heic', 'image/heif']
  ),
  (
    'site-media',
    'site-media',
    false,
    10485760,
    array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/bmp', 'image/tiff', 'image/heic', 'image/heif']
  )
on conflict (id) do update
set name = excluded.name,
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "SVARP family can read project media"
  on storage.objects;
create policy "SVARP family can read project media"
  on storage.objects for select to authenticated
  using (
    bucket_id in ('material-media', 'house-documents', 'receipts', 'site-media')
    and public.can_access_project_storage_object(name, array['owner', 'editor', 'viewer'])
  );

drop policy if exists "SVARP editors can upload project media"
  on storage.objects;
create policy "SVARP editors can upload project media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('material-media', 'house-documents', 'receipts', 'site-media')
    and public.can_access_project_storage_object(name, array['owner', 'editor'])
  );

drop policy if exists "SVARP editors can update project media"
  on storage.objects;
create policy "SVARP editors can update project media"
  on storage.objects for update to authenticated
  using (
    bucket_id in ('material-media', 'house-documents', 'receipts', 'site-media')
    and public.can_access_project_storage_object(name, array['owner', 'editor'])
  )
  with check (
    bucket_id in ('material-media', 'house-documents', 'receipts', 'site-media')
    and public.can_access_project_storage_object(name, array['owner', 'editor'])
  );

drop policy if exists "SVARP family can delete project media"
  on storage.objects;
create policy "SVARP family can delete project media"
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('material-media', 'house-documents', 'receipts', 'site-media')
    and (
      public.can_access_project_storage_object(name, array['owner'])
      or (
        split_part(name, '/', 2) = 'backups'
        and public.can_access_project_storage_object(name, array['owner', 'editor'])
      )
    )
  );
