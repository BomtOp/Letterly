-- One letter for many people, the signed paper copy kept beside its letter, and blank letterheads that close with the writer's name.

/* ---------- copies ---------- */

-- {"keys": [blank, ...], "rows": [[answer, ...], ...]}: one copy of the document for each row. It is part of the draft, so whoever
-- approves the document approves the list, and nobody can change it afterwards.
alter table public.documents add column copies jsonb
  check (copies is null or (jsonb_typeof(copies -> 'keys') = 'array' and jsonb_typeof(copies -> 'rows') = 'array'
    and jsonb_array_length(copies -> 'rows') between 1 and 100 and pg_column_size(copies) < 200000));
grant insert (copies), update (copies) on public.documents to authenticated;

/* ---------- signed copies ---------- */

-- A scan or photo of the letter after it was signed on paper.
create table public.signed_copies (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents on delete cascade,
  path text not null unique,
  name text not null check (length(name) between 1 and 200),
  added_by uuid references public.profiles on delete set null,
  added_by_name text not null default '',
  created_at timestamptz not null default now()
);
create index on public.signed_copies (document_id);
create index on public.signed_copies (added_by);
alter table public.signed_copies enable row level security;
revoke all on public.signed_copies from anon, authenticated;
-- Like photographs, they are added and removed through the server, which checks the file and who is asking.
grant select on public.signed_copies to authenticated;
grant all on public.signed_copies to service_role;
create policy "read" on public.signed_copies for select to authenticated using (private.can_view_document(document_id));
update storage.buckets set allowed_mime_types = '{image/jpeg,application/pdf}' where id = 'documents';

/* ---------- blank letterheads ---------- */

-- Only where nobody has edited them.
update public.templates set content = '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Date:","marks":[{"type":"bold"}]},{"type":"text","text":" "},{"type":"field","attrs":{"key":"date"}}]},{"type":"paragraph","content":[{"type":"text","text":"Start writing here."}]},{"type":"paragraph","content":[{"type":"text","text":"Yours sincerely,"}]},{"type":"paragraph","content":[{"type":"field","attrs":{"key":"sender.name"},"marks":[{"type":"bold"}]},{"type":"hardBreak"},{"type":"field","attrs":{"key":"sender.designation"}}]}]}'::jsonb
where slug in ('college-letterhead', 'department-letterhead', 'club-letterhead')
  and content = '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Date:","marks":[{"type":"bold"}]},{"type":"text","text":" "},{"type":"field","attrs":{"key":"date"}}]},{"type":"paragraph","content":[{"type":"text","text":"Start writing here."}]}]}'::jsonb;
