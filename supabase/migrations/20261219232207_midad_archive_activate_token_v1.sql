-- RECOVERED FROM: supabase_migrations.schema_migrations.statements[1] on project btkxsrqjgriaafzsacei
-- Provenance: exact SQL statement text recorded by Supabase for the applied migration.
-- This is a ledger-based recovery, not a byte-for-byte recovery of the original Git file.
-- Do not re-apply to the production project; validate on a disposable database first.

CREATE OR REPLACE FUNCTION public.midad_archive_activate(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_hash bytea;
BEGIN
  IF p_token IS NULL OR length(p_token) <> 64 OR p_token !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'archive_activation_invalid_token' USING ERRCODE = '22023';
  END IF;

  v_hash := extensions.digest(p_token, 'sha256');

  INSERT INTO midad_ops.archive_ingest_guard(singleton, token_sha256, active, updated_at)
  VALUES (true, v_hash, true, now())
  ON CONFLICT (singleton) DO UPDATE
    SET token_sha256 = excluded.token_sha256,
        active = true,
        updated_at = now();

  RETURN pg_catalog.jsonb_build_object('ok', true, 'active', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.midad_archive_activate(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.midad_archive_activate(text) TO anon;
