create extension if not exists pgcrypto;

create table if not exists public.construction_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  location text not null default 'Bettiah, Bihar, India',
  construction_type text not null default 'G+1 residential',
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_members (
  project_id uuid not null references public.construction_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create or replace function public.has_project_role(target_project_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_members
    where project_id = target_project_id
      and user_id = (select auth.uid())
      and role = any(allowed_roles)
  );
$$;

revoke all on function public.has_project_role(uuid, text[]) from public;
grant execute on function public.has_project_role(uuid, text[]) to authenticated;

create or replace function public.add_project_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.project_members (project_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end;
$$;

drop trigger if exists construction_project_owner_membership on public.construction_projects;
create trigger construction_project_owner_membership
  after insert on public.construction_projects
  for each row execute function public.add_project_owner_membership();

create table if not exists public.construction_stages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.construction_projects(id) on delete cascade,
  template_id text,
  name text not null,
  name_hi text not null,
  description text not null default '',
  description_hi text not null default '',
  sequence integer not null check (sequence > 0),
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'completed', 'needs_check', 'paused', 'not_applicable')),
  not_applicable_reason text,
  weight numeric check (weight is null or weight > 0),
  is_applicable boolean not null default true,
  planned_start_date date,
  actual_start_date date,
  planned_end_date date,
  actual_end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, sequence),
  unique (id, project_id),
  check (is_applicable or length(trim(coalesce(not_applicable_reason, ''))) > 0),
  check (status <> 'not_applicable' or length(trim(coalesce(not_applicable_reason, ''))) > 0)
);

create table if not exists public.construction_activities (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.construction_projects(id) on delete cascade,
  stage_id uuid not null references public.construction_stages(id) on delete cascade,
  name text not null,
  name_hi text not null,
  description text not null default '',
  description_hi text not null default '',
  importance text not null default 'normal' check (importance in ('normal', 'critical')),
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'completed', 'needs_check', 'paused', 'not_applicable')),
  not_applicable_reason text,
  unit text,
  planned_quantity numeric check (planned_quantity is null or planned_quantity >= 0),
  completed_quantity numeric check (completed_quantity is null or completed_quantity >= 0),
  weight numeric check (weight is null or weight > 0),
  planned_start_date date,
  actual_start_date date,
  planned_end_date date,
  actual_end_date date,
  responsible_person text,
  verified_by text,
  verified_at timestamptz,
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'pending', 'verified')),
  quantity_revision_reason text,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (stage_id, name),
  unique (id, project_id),
  foreign key (stage_id, project_id) references public.construction_stages(id, project_id) on delete cascade,
  check (completed_quantity is null or planned_quantity is null or completed_quantity <= planned_quantity
    or length(trim(coalesce(quantity_revision_reason, ''))) > 0),
  check (verification_status <> 'verified' or
    (length(trim(coalesce(verified_by, ''))) > 0 and verified_at is not null)),
  check (status <> 'not_applicable' or length(trim(coalesce(not_applicable_reason, ''))) > 0)
);

create table if not exists public.construction_progress_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.construction_projects(id) on delete cascade,
  activity_id uuid not null references public.construction_activities(id) on delete cascade,
  update_date date not null default current_date,
  quantity_completed numeric check (quantity_completed is null or quantity_completed >= 0),
  status text not null
    check (status in ('not_started', 'in_progress', 'completed', 'needs_check', 'paused', 'not_applicable')),
  description text not null default '',
  reported_by text not null default '',
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'pending', 'verified')),
  verified_by text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (activity_id, project_id) references public.construction_activities(id, project_id) on delete cascade,
  check (verification_status <> 'verified' or
    (length(trim(coalesce(verified_by, ''))) > 0 and verified_at is not null))
);

create table if not exists public.construction_stage_templates (
  id text primary key,
  name text not null,
  description text not null default '',
  construction_type text not null,
  template_version integer not null default 1,
  template_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.construction_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_generated_summaries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.construction_projects(id) on delete cascade,
  summary_type text not null,
  period_start date not null,
  period_end date not null,
  source_snapshot jsonb not null default '{}'::jsonb,
  generated_content jsonb not null,
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);

create table if not exists public.construction_audit_log (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.construction_projects(id) on delete cascade,
  table_name text not null,
  record_id uuid not null,
  operation text not null check (operation in ('insert', 'update', 'delete')),
  actor_id uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now(),
  before_data jsonb,
  after_data jsonb
);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.audit_construction_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_record jsonb;
  new_record jsonb;
  project_record_id uuid;
  changed_record_id uuid;
begin
  if tg_op <> 'INSERT' then old_record := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then new_record := to_jsonb(new); end if;
  project_record_id := coalesce((new_record ->> 'project_id')::uuid, (old_record ->> 'project_id')::uuid);
  changed_record_id := coalesce((new_record ->> 'id')::uuid, (old_record ->> 'id')::uuid);
  insert into public.construction_audit_log (
    project_id, table_name, record_id, operation, actor_id, before_data, after_data
  ) values (
    project_record_id, tg_table_name, changed_record_id, lower(tg_op), (select auth.uid()), old_record, new_record
  );
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists construction_stages_touch_updated_at on public.construction_stages;
create trigger construction_stages_touch_updated_at
  before update on public.construction_stages
  for each row execute function public.touch_updated_at();
drop trigger if exists construction_activities_touch_updated_at on public.construction_activities;
create trigger construction_activities_touch_updated_at
  before update on public.construction_activities
  for each row execute function public.touch_updated_at();
drop trigger if exists construction_stages_audit on public.construction_stages;
create trigger construction_stages_audit
  after insert or update or delete on public.construction_stages
  for each row execute function public.audit_construction_record();
drop trigger if exists construction_activities_audit on public.construction_activities;
create trigger construction_activities_audit
  after insert or update or delete on public.construction_activities
  for each row execute function public.audit_construction_record();
drop trigger if exists construction_progress_updates_audit on public.construction_progress_updates;
create trigger construction_progress_updates_audit
  after insert or update or delete on public.construction_progress_updates
  for each row execute function public.audit_construction_record();

alter table public.construction_projects enable row level security;
alter table public.project_members enable row level security;
alter table public.construction_stages enable row level security;
alter table public.construction_activities enable row level security;
alter table public.construction_progress_updates enable row level security;
alter table public.construction_stage_templates enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_generated_summaries enable row level security;
alter table public.construction_audit_log enable row level security;

create policy "Project members can view their project"
  on public.construction_projects for select to authenticated
  using (public.has_project_role(id, array['owner', 'editor', 'viewer']));
create policy "Authenticated users can create projects"
  on public.construction_projects for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy "Project owners and editors can update projects"
  on public.construction_projects for update to authenticated
  using (public.has_project_role(id, array['owner', 'editor']))
  with check (public.has_project_role(id, array['owner', 'editor']));
create policy "Project owners can delete projects"
  on public.construction_projects for delete to authenticated
  using (public.has_project_role(id, array['owner']));

create policy "Project members can view membership"
  on public.project_members for select to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor', 'viewer']));
create policy "Project owners can manage membership"
  on public.project_members for insert to authenticated
  with check (public.has_project_role(project_id, array['owner']));
create policy "Project owners can update membership"
  on public.project_members for update to authenticated
  using (public.has_project_role(project_id, array['owner']))
  with check (public.has_project_role(project_id, array['owner']));
create policy "Project owners can remove membership"
  on public.project_members for delete to authenticated
  using (public.has_project_role(project_id, array['owner']));

create policy "Members can view construction stages"
  on public.construction_stages for select to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor', 'viewer']));
create policy "Editors can create construction stages"
  on public.construction_stages for insert to authenticated
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Editors can update construction stages"
  on public.construction_stages for update to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor']))
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Owners can delete construction stages"
  on public.construction_stages for delete to authenticated
  using (public.has_project_role(project_id, array['owner']));

create policy "Members can view construction activities"
  on public.construction_activities for select to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor', 'viewer']));
create policy "Editors can create construction activities"
  on public.construction_activities for insert to authenticated
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Editors can update construction activities"
  on public.construction_activities for update to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor']))
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Owners can delete construction activities"
  on public.construction_activities for delete to authenticated
  using (public.has_project_role(project_id, array['owner']));

create policy "Members can view progress updates"
  on public.construction_progress_updates for select to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor', 'viewer']));
create policy "Editors can create progress updates"
  on public.construction_progress_updates for insert to authenticated
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Editors can update progress updates"
  on public.construction_progress_updates for update to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor']))
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Owners can delete progress updates"
  on public.construction_progress_updates for delete to authenticated
  using (public.has_project_role(project_id, array['owner']));

create policy "Signed-in users can read stage templates"
  on public.construction_stage_templates for select to authenticated using (true);

create policy "Members can view AI conversations"
  on public.ai_conversations for select to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor', 'viewer']));
create policy "Editors can create AI conversations"
  on public.ai_conversations for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.has_project_role(project_id, array['owner', 'editor'])
  );
create policy "Members can view conversation messages"
  on public.ai_messages for select to authenticated
  using (
    exists (
      select 1 from public.ai_conversations c
      where c.id = conversation_id
        and public.has_project_role(c.project_id, array['owner', 'editor', 'viewer'])
    )
  );
create policy "Users can add their own questions"
  on public.ai_messages for insert to authenticated
  with check (
    role = 'user'
    and exists (
      select 1 from public.ai_conversations c
      where c.id = conversation_id and c.user_id = (select auth.uid())
    )
  );

create policy "Members can view AI summaries"
  on public.ai_generated_summaries for select to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor', 'viewer']));
create policy "Editors can create AI summaries"
  on public.ai_generated_summaries for insert to authenticated
  with check (public.has_project_role(project_id, array['owner', 'editor']));

create policy "Owners and editors can view audit log"
  on public.construction_audit_log for select to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor']));
