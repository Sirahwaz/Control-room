-- RECOVERED FROM: supabase_migrations.schema_migrations.statements[1] on project btkxsrqjgriaafzsacei
-- Provenance: exact SQL statement text recorded by Supabase for the applied migration.
-- This is a ledger-based recovery, not a byte-for-byte recovery of the original Git file.
-- Do not re-apply to the production project; validate on a disposable database first.

REVOKE ALL ON FUNCTION public.midad_archive_activate(text) FROM PUBLIC, anon, authenticated;
DROP FUNCTION IF EXISTS public.midad_archive_activate(text);
