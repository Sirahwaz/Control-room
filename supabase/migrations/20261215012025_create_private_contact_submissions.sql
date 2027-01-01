-- RECOVERED FROM: supabase_migrations.schema_migrations.statements[1] on project btkxsrqjgriaafzsacei
-- Provenance: exact SQL statement text recorded by Supabase for the applied migration.
-- This is a ledger-based recovery, not a byte-for-byte recovery of the original Git file.
-- Do not re-apply to the production project; validate on a disposable database first.

create table if not exists public.contact_submissions (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null check (char_length(email) between 5 and 254),
  goal text not null check (goal in ('new_project', 'integration', 'automation', 'other')),
  message text not null check (char_length(message) between 10 and 5000),
  created_at timestamptz not null default now()
);

alter table public.contact_submissions enable row level security;

revoke all on table public.contact_submissions from public, anon, authenticated;
grant insert, select on table public.contact_submissions to service_role;

create index if not exists contact_submissions_created_at_idx
  on public.contact_submissions (created_at desc);
