revoke all on public.shared_project_state from public, anon, authenticated;
grant select, insert, update, delete
  on public.shared_project_state to service_role;

drop policy if exists "Anyone can read the shared project state"
  on public.shared_project_state;

revoke all on function public.save_shared_project_state(integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_shared_project_state(integer, jsonb)
  to service_role;

update storage.buckets
set public = false
where id = 'svar-shared-files';

drop policy if exists "Anyone can read shared project files"
  on storage.objects;
drop policy if exists "Anyone can upload shared project files"
  on storage.objects;
drop policy if exists "Anyone can replace shared project files"
  on storage.objects;
drop policy if exists "Anyone can delete shared project files"
  on storage.objects;

do $$
begin
  if exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'shared_project_state'
  )
  then
    alter publication supabase_realtime
      drop table public.shared_project_state;
  end if;
end;
$$;
