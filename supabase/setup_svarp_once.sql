-- BEGIN supabase\migrations\20261208000000_construction_journey.sql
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

-- END supabase\migrations\20261208000000_construction_journey.sql
-- BEGIN supabase\migrations\20261208230000_family_modules.sql
create table if not exists public.project_contacts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.construction_projects(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('family', 'contractor', 'supplier', 'engineer', 'architect', 'labor', 'other')),
  phone text not null,
  whatsapp text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, project_id)
);

create table if not exists public.project_places (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.construction_projects(id) on delete cascade,
  name text not null,
  address text not null default '',
  latitude double precision,
  longitude double precision,
  category text not null default 'other',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, project_id),
  check (latitude is null or latitude between -90 and 90),
  check (longitude is null or longitude between -180 and 180),
  check ((latitude is null) = (longitude is null))
);

create table if not exists public.project_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.construction_projects(id) on delete cascade,
  title text not null,
  category text not null check (category in ('receipt', 'plan', 'contract', 'other')),
  file_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 20971520),
  document_date date not null default current_date,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (id, project_id)
);

create table if not exists public.project_expenses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.construction_projects(id) on delete cascade,
  title text not null,
  amount numeric(14, 2) not null check (amount > 0),
  category text not null,
  person text not null default '',
  expense_date date not null default current_date,
  description text not null default '',
  document_id uuid,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, project_id),
  foreign key (document_id, project_id)
    references public.project_documents(id, project_id) on delete set null (document_id)
);

create table if not exists public.project_payments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.construction_projects(id) on delete cascade,
  recipient text not null,
  amount numeric(14, 2) not null check (amount > 0),
  payment_method text not null check (payment_method in ('cash', 'upi', 'bank', 'cheque', 'other')),
  payment_date date not null default current_date,
  transaction_reference text not null default '',
  document_id uuid,
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, project_id),
  foreign key (document_id, project_id)
    references public.project_documents(id, project_id) on delete set null (document_id)
);

create index if not exists project_contacts_project_idx on public.project_contacts(project_id);
create index if not exists project_places_project_idx on public.project_places(project_id);
create index if not exists project_documents_project_date_idx on public.project_documents(project_id, document_date desc);
create index if not exists project_expenses_project_date_idx on public.project_expenses(project_id, expense_date desc);
create index if not exists project_payments_project_date_idx on public.project_payments(project_id, payment_date desc);

create or replace function public.can_access_project_storage_object(object_name text, allowed_roles text[])
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  project_text text;
begin
  project_text := split_part(object_name, '/', 1);
  if project_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.has_project_role(project_text::uuid, allowed_roles);
exception
  when invalid_text_representation then return false;
end;
$$;

revoke all on function public.can_access_project_storage_object(text, text[]) from public;
grant execute on function public.can_access_project_storage_object(text, text[]) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'svarp-project-documents',
  'svarp-project-documents',
  false,
  20971520,
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do update
set public = false, file_size_limit = 20971520;

alter table public.project_contacts enable row level security;
alter table public.project_places enable row level security;
alter table public.project_documents enable row level security;
alter table public.project_expenses enable row level security;
alter table public.project_payments enable row level security;

create policy "Members can view project contacts"
  on public.project_contacts for select to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor', 'viewer']));
create policy "Editors can add project contacts"
  on public.project_contacts for insert to authenticated
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Editors can update project contacts"
  on public.project_contacts for update to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor']))
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Owners can remove project contacts"
  on public.project_contacts for delete to authenticated
  using (public.has_project_role(project_id, array['owner']));

create policy "Members can view project places"
  on public.project_places for select to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor', 'viewer']));
create policy "Editors can add project places"
  on public.project_places for insert to authenticated
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Editors can update project places"
  on public.project_places for update to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor']))
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Owners can remove project places"
  on public.project_places for delete to authenticated
  using (public.has_project_role(project_id, array['owner']));

create policy "Members can view project documents"
  on public.project_documents for select to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor', 'viewer']));
create policy "Editors can add project documents"
  on public.project_documents for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.has_project_role(project_id, array['owner', 'editor'])
  );
create policy "Editors can update project documents"
  on public.project_documents for update to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor']))
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Owners can remove project documents"
  on public.project_documents for delete to authenticated
  using (public.has_project_role(project_id, array['owner']));

create policy "Members can view project expenses"
  on public.project_expenses for select to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor', 'viewer']));
create policy "Editors can add project expenses"
  on public.project_expenses for insert to authenticated
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Editors can update project expenses"
  on public.project_expenses for update to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor']))
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Owners can remove project expenses"
  on public.project_expenses for delete to authenticated
  using (public.has_project_role(project_id, array['owner']));

create policy "Members can view project payments"
  on public.project_payments for select to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor', 'viewer']));
create policy "Editors can add project payments"
  on public.project_payments for insert to authenticated
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Editors can update project payments"
  on public.project_payments for update to authenticated
  using (public.has_project_role(project_id, array['owner', 'editor']))
  with check (public.has_project_role(project_id, array['owner', 'editor']));
create policy "Owners can remove project payments"
  on public.project_payments for delete to authenticated
  using (public.has_project_role(project_id, array['owner']));

create policy "SVARP project members may read stored documents"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'svarp-project-documents'
    and public.can_access_project_storage_object(name, array['owner', 'editor', 'viewer'])
  );
create policy "SVARP project editors may upload documents"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'svarp-project-documents'
    and public.can_access_project_storage_object(name, array['owner', 'editor'])
  );
create policy "SVARP project editors may update documents"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'svarp-project-documents'
    and public.can_access_project_storage_object(name, array['owner', 'editor'])
  )
  with check (
    bucket_id = 'svarp-project-documents'
    and public.can_access_project_storage_object(name, array['owner', 'editor'])
  );
create policy "SVARP project owners may delete documents"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'svarp-project-documents'
    and public.can_access_project_storage_object(name, array['owner'])
  );

drop trigger if exists project_contacts_touch_updated_at on public.project_contacts;
create trigger project_contacts_touch_updated_at
  before update on public.project_contacts
  for each row execute function public.touch_updated_at();
drop trigger if exists project_places_touch_updated_at on public.project_places;
create trigger project_places_touch_updated_at
  before update on public.project_places
  for each row execute function public.touch_updated_at();
drop trigger if exists project_expenses_touch_updated_at on public.project_expenses;
create trigger project_expenses_touch_updated_at
  before update on public.project_expenses
  for each row execute function public.touch_updated_at();
drop trigger if exists project_payments_touch_updated_at on public.project_payments;
create trigger project_payments_touch_updated_at
  before update on public.project_payments
  for each row execute function public.touch_updated_at();

drop trigger if exists project_contacts_audit on public.project_contacts;
create trigger project_contacts_audit
  after insert or update or delete on public.project_contacts
  for each row execute function public.audit_construction_record();
drop trigger if exists project_places_audit on public.project_places;
create trigger project_places_audit
  after insert or update or delete on public.project_places
  for each row execute function public.audit_construction_record();
drop trigger if exists project_expenses_audit on public.project_expenses;
create trigger project_expenses_audit
  after insert or update or delete on public.project_expenses
  for each row execute function public.audit_construction_record();
drop trigger if exists project_payments_audit on public.project_payments;
create trigger project_payments_audit
  after insert or update or delete on public.project_payments
  for each row execute function public.audit_construction_record();

-- END supabase\migrations\20261208230000_family_modules.sql
-- BEGIN supabase\migrations\20261208234000_project_state_backups.sql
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

-- END supabase\migrations\20261208234000_project_state_backups.sql
-- BEGIN supabase\migrations\20261209003000_use_media_buckets.sql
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

-- END supabase\migrations\20261209003000_use_media_buckets.sql


-- BEGIN supabase\migrations\20261209010000_public_shared_state.sql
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

-- END supabase\migrations\20261209010000_public_shared_state.sql

-- START supabase\migrations\20261209020000_secure_shared_access.sql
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
-- END supabase\migrations\20261209020000_secure_shared_access.sql

-- START supabase\migrations\20261209030000_shared_password_login_limits.sql
create table if not exists public.shared_password_login_limits (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  failed_attempts integer not null default 0 check (failed_attempts between 0 and 5),
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists shared_password_login_limits_updated_idx
  on public.shared_password_login_limits(updated_at);

alter table public.shared_password_login_limits enable row level security;
revoke all on public.shared_password_login_limits from public, anon, authenticated;
grant select, insert, update, delete
  on public.shared_password_login_limits to service_role;

create or replace function public.consume_shared_password_login_attempt(
  p_attempt_key text,
  p_password_matches boolean
)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_attempt public.shared_password_login_limits%rowtype;
  v_attempts integer;
  v_window_started_at timestamptz;
  v_locked_until timestamptz;
begin
  if p_attempt_key is null
    or p_attempt_key !~ '^[0-9a-f]{64}$'
    or p_password_matches is null
  then
    raise exception 'invalid_login_attempt' using errcode = '22023';
  end if;

  delete from public.shared_password_login_limits
  where key_hash in (
    select key_hash
    from public.shared_password_login_limits
    where updated_at < v_now - interval '24 hours'
    order by updated_at
    limit 50
  );

  insert into public.shared_password_login_limits (key_hash)
  values (p_attempt_key)
  on conflict (key_hash) do nothing;

  select *
  into v_attempt
  from public.shared_password_login_limits
  where key_hash = p_attempt_key
  for update;

  if v_attempt.locked_until is not null and v_attempt.locked_until > v_now then
    return query
      select false,
        greatest(1, ceil(extract(epoch from (v_attempt.locked_until - v_now)))::integer);
    return;
  end if;

  if p_password_matches then
    delete from public.shared_password_login_limits
    where key_hash = p_attempt_key;
    return query select true, 0;
    return;
  end if;

  if v_attempt.window_started_at <= v_now - interval '15 minutes' then
    v_attempts := 1;
    v_window_started_at := v_now;
  else
    v_attempts := v_attempt.failed_attempts + 1;
    v_window_started_at := v_attempt.window_started_at;
  end if;

  if v_attempts >= 5 then
    v_locked_until := v_now + interval '15 minutes';
  else
    v_locked_until := null;
  end if;

  update public.shared_password_login_limits
  set failed_attempts = v_attempts,
      window_started_at = v_window_started_at,
      locked_until = v_locked_until,
      updated_at = v_now
  where key_hash = p_attempt_key;

  return query
    select false,
      case
        when v_locked_until is null then 0
        else greatest(1, ceil(extract(epoch from (v_locked_until - v_now)))::integer)
      end;
end;
$$;

revoke all on function public.consume_shared_password_login_attempt(text, boolean)
  from public, anon, authenticated;
grant execute on function public.consume_shared_password_login_attempt(text, boolean)
  to service_role;
-- END supabase\migrations\20261209030000_shared_password_login_limits.sql
