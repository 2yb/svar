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
