-- Latterly: core schema.
-- Rule of thumb: people write drafts directly (row level security + column grants);
-- everything that changes a document's standing goes through the functions in 0002.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create type public.app_role as enum ('super_admin', 'management', 'hod', 'faculty', 'club_head', 'student');
create type public.doc_status as enum ('draft', 'submitted', 'under_review', 'approved', 'rejected', 'issued');
create type public.doc_category as enum (
  'leave', 'permission', 'on_duty', 'bonafide', 'event_proposal', 'club', 'sponsorship',
  'circular', 'event_report', 'certificate', 'administrative');
create type public.template_collection as enum ('letterhead', 'department', 'club', 'student', 'event', 'faculty');
create type public.asset_kind as enum (
  'letterhead', 'college_logo', 'department_logo', 'club_logo', 'accreditation', 'partner', 'photo', 'signature');
create type public.person_category as enum (
  'chairman', 'vice_chairman', 'secretary', 'director', 'principal', 'dean', 'hod',
  'faculty_coordinator', 'administrative_officer', 'club_head', 'student_representative');
create type public.approval_status as enum ('pending', 'approved', 'rejected', 'skipped', 'withdrawn');

/* ---------- the college ---------- */

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 160),
  code text not null unique check (code ~ '^[A-Z0-9&-]{1,12}$'),
  logo_asset_id uuid,
  created_at timestamptz not null default now()
);

create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 160),
  code text not null unique check (code ~ '^[A-Z0-9&-]{1,12}$'),
  department_id uuid references public.departments on delete set null,
  logo_asset_id uuid,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null,
  full_name text not null default '' check (length(full_name) <= 120),
  role public.app_role not null default 'student',
  department_id uuid references public.departments on delete set null,
  club_id uuid references public.clubs on delete set null,
  roll_no text not null default '' check (length(roll_no) <= 40),
  designation text not null default '' check (length(designation) <= 120),
  year_section text not null default '' check (length(year_section) <= 60),
  phone text not null default '' check (length(phone) <= 30),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Files are never overwritten or removed while a document may still point at them: assets are archived.
create table public.assets (
  id uuid primary key default gen_random_uuid(),
  kind public.asset_kind not null,
  name text not null check (length(trim(name)) between 1 and 120),
  bucket text not null check (bucket in ('brand', 'people', 'signatures')),
  path text not null unique,
  width int not null check (width > 0),
  height int not null check (height > 0),
  department_id uuid references public.departments on delete set null,
  club_id uuid references public.clubs on delete set null,
  archived boolean not null default false,
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  check ((kind = 'signature') = (bucket = 'signatures')),
  check ((kind = 'photo') = (bucket = 'people'))
);
alter table public.departments add foreign key (logo_asset_id) references public.assets on delete set null;
alter table public.clubs add foreign key (logo_asset_id) references public.assets on delete set null;

create table public.institution (
  id boolean primary key default true check (id),
  name text not null default '',
  short_name text not null default '' check (length(short_name) <= 20),
  address text not null default '',
  city text not null default '',
  phone text not null default '',
  email text not null default '',
  website text not null default '',
  logo_asset_id uuid references public.assets on delete set null,
  letterhead_asset_id uuid references public.assets on delete set null,
  ref_format text not null default '{COLLEGE}/{UNIT}/{YEAR}/{SEQ}' check (ref_format like '%{SEQ}%'),
  updated_at timestamptz not null default now()
);
insert into public.institution default values;

create table public.people (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  designation text not null check (length(trim(designation)) between 1 and 160),
  category public.person_category not null,
  department_id uuid references public.departments on delete set null,
  club_id uuid references public.clubs on delete set null,
  email text not null default '',
  phone text not null default '',
  photo_asset_id uuid references public.assets on delete set null,
  signature_asset_id uuid references public.assets on delete set null,
  profile_id uuid unique references public.profiles on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

/* ---------- templates and approval routes ---------- */

create table public.approval_chains (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  -- [{ "name", "role", "scope": "department"|"club"|"college", "profile_id" }]
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 8),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index one_default_chain on public.approval_chains (is_default) where is_default;

create table public.letterheads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  layout jsonb not null default '{}' check (jsonb_typeof(layout) = 'object'),
  department_id uuid references public.departments on delete cascade,
  club_id uuid references public.clubs on delete cascade,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index one_default_letterhead on public.letterheads (is_default) where is_default;

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  name text not null check (length(trim(name)) between 1 and 120),
  description text not null default '' check (length(description) <= 400),
  category public.doc_category not null,
  collection public.template_collection not null,
  content jsonb not null check (content ->> 'type' = 'doc' and pg_column_size(content) < 200000),
  -- [{ "key", "label", "type", "required", "hint", "options" }]
  fields jsonb not null default '[]' check (jsonb_typeof(fields) = 'array' and jsonb_array_length(fields) <= 40),
  layout jsonb not null default '{}' check (jsonb_typeof(layout) = 'object'),
  letterhead_id uuid references public.letterheads on delete set null,
  chain_id uuid references public.approval_chains on delete set null,
  needs_recipient boolean not null default true,
  allowed_roles public.app_role[] not null default enum_range(null::public.app_role),
  department_id uuid references public.departments on delete cascade,
  club_id uuid references public.clubs on delete cascade,
  archived boolean not null default false,
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

/* ---------- documents ---------- */

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles on delete restrict,
  template_id uuid references public.templates on delete set null,
  category public.doc_category not null,
  title text not null check (length(trim(title)) between 1 and 200),
  status public.doc_status not null default 'draft',
  content jsonb not null check (content ->> 'type' = 'doc' and pg_column_size(content) < 400000),
  plain_text text not null default '',
  fields jsonb not null default '[]',
  field_values jsonb not null default '{}' check (jsonb_typeof(field_values) = 'object' and pg_column_size(field_values) < 60000),
  layout jsonb not null default '{}' check (jsonb_typeof(layout) = 'object' and pg_column_size(layout) < 20000),
  -- Names, designations and logos as they were when the document was submitted. Written only by the database.
  context jsonb not null default '{}',
  needs_recipient boolean not null default true,
  recipient_id uuid references public.people on delete set null,
  department_id uuid references public.departments on delete set null,
  club_id uuid references public.clubs on delete set null,
  letterhead_id uuid references public.letterheads on delete set null,
  chain_id uuid references public.approval_chains on delete set null,
  doc_date date not null default current_date,
  ref_no text unique,
  version int not null default 0,
  round int not null default 0,
  submitted_at timestamptz,
  approved_at timestamptz,
  issued_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.documents (owner_id, updated_at desc);
create index on public.documents (status, updated_at desc);
create index on public.documents (department_id);
create index on public.documents (club_id);

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents on delete cascade,
  version int not null,
  label text not null default '',
  snapshot jsonb not null,
  created_by uuid references public.profiles on delete set null,
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  unique (document_id, version)
);

-- Photographs placed in a document, such as the enclosures of an event report.
create table public.document_files (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents on delete cascade,
  path text not null unique,
  width int not null check (width > 0),
  height int not null check (height > 0),
  created_at timestamptz not null default now()
);
create index on public.document_files (document_id);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents on delete cascade,
  round int not null,
  position int not null,
  name text not null,
  role public.app_role,
  scope text not null default 'college' check (scope in ('department', 'club', 'college')),
  profile_id uuid references public.profiles on delete set null,
  status public.approval_status not null default 'pending',
  acted_by uuid references public.profiles on delete set null,
  acted_by_name text,
  override boolean not null default false,
  comment text not null default '',
  acted_at timestamptz,
  unique (document_id, round, position)
);

create table public.document_events (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.documents on delete cascade,
  actor_id uuid references public.profiles on delete set null,
  actor_name text not null default '',
  action text not null,
  detail text not null default '',
  at timestamptz not null default now()
);
create index on public.document_events (document_id, id);

-- Email addresses the server is about to make an account for. Nobody else can sign up.
create table private.expected_accounts (
  email text primary key,
  at timestamptz not null default now()
);
create table private.ref_counters (
  scope text primary key,
  last int not null default 0
);
create table private.ai_usage (
  profile_id uuid not null references public.profiles on delete cascade,
  day date not null default current_date,
  used int not null default 0,
  primary key (profile_id, day)
);
