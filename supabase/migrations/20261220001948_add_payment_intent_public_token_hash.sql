-- RECOVERED FROM: supabase_migrations.schema_migrations.statements[1] on project btkxsrqjgriaafzsacei
-- Provenance: exact SQL statement text recorded by Supabase for the applied migration.
-- This is a ledger-based recovery, not a byte-for-byte recovery of the original Git file.
-- Do not re-apply to the production project; validate on a disposable database first.

alter table public.midad_payment_intents add column if not exists public_token_hash text;
create unique index if not exists midad_payment_intents_public_token_hash_uidx on public.midad_payment_intents(public_token_hash) where public_token_hash is not null;
comment on column public.midad_payment_intents.public_token_hash is 'SHA-256 hash of one-time customer status token; raw token is never stored.';
