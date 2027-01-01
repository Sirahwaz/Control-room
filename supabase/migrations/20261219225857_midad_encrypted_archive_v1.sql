-- RECOVERED FROM: supabase_migrations.schema_migrations.statements[1] on project btkxsrqjgriaafzsacei
-- Provenance: exact SQL statement text recorded by Supabase for the applied migration.
-- This is a ledger-based recovery, not a byte-for-byte recovery of the original Git file.
-- Do not re-apply to the production project; validate on a disposable database first.

CREATE TABLE IF NOT EXISTS midad_ops.archive_ingest_guard (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  token_sha256 bytea NOT NULL,
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS midad_ops.archive_batches (
  archive_id uuid PRIMARY KEY,
  source_project_ref text NOT NULL,
  source_schema text NOT NULL,
  source_table text NOT NULL,
  source_filter text NOT NULL,
  expected_rows bigint NOT NULL CHECK (expected_rows >= 0),
  expected_chunks integer NOT NULL CHECK (expected_chunks >= 0),
  encryption_algorithm text NOT NULL,
  compression_algorithm text NOT NULL,
  state text NOT NULL DEFAULT 'RECEIVING'
    CHECK (state IN ('RECEIVING','VERIFIED','SOURCE_PRUNED','FAILED')),
  archived_rows bigint NOT NULL DEFAULT 0,
  uploaded_chunks integer NOT NULL DEFAULT 0,
  total_cipher_bytes bigint NOT NULL DEFAULT 0,
  manifest_sha256 text,
  created_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz,
  source_pruned_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS midad_ops.archive_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  archive_id uuid NOT NULL REFERENCES midad_ops.archive_batches(archive_id) ON DELETE RESTRICT,
  chunk_index integer NOT NULL CHECK (chunk_index >= 0),
  row_count integer NOT NULL CHECK (row_count > 0),
  first_record_key text,
  last_record_key text,
  plaintext_sha256 text NOT NULL CHECK (plaintext_sha256 ~ '^[0-9a-f]{64}$'),
  ciphertext_sha256 text NOT NULL CHECK (ciphertext_sha256 ~ '^[0-9a-f]{64}$'),
  ciphertext bytea NOT NULL,
  byte_length integer NOT NULL CHECK (byte_length = octet_length(ciphertext)),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (archive_id, chunk_index)
);

ALTER TABLE midad_ops.archive_ingest_guard ENABLE ROW LEVEL SECURITY;
ALTER TABLE midad_ops.archive_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE midad_ops.archive_chunks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE midad_ops.archive_ingest_guard FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE midad_ops.archive_batches FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE midad_ops.archive_chunks FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.midad_archive_ingest(
  p_token text,
  p_archive_id uuid,
  p_source_project_ref text,
  p_source_schema text,
  p_source_table text,
  p_chunk_index integer,
  p_row_count integer,
  p_first_record_key text,
  p_last_record_key text,
  p_plaintext_sha256 text,
  p_ciphertext_sha256 text,
  p_ciphertext_base64 text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_token_hash bytea;
  v_ciphertext bytea;
  v_chunk_id uuid;
  v_batch midad_ops.archive_batches%ROWTYPE;
BEGIN
  SELECT token_sha256 INTO v_token_hash
  FROM midad_ops.archive_ingest_guard
  WHERE singleton = true AND active = true;

  IF v_token_hash IS NULL OR extensions.digest(coalesce(p_token,''), 'sha256') <> v_token_hash THEN
    RAISE EXCEPTION 'archive_ingest_forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_source_project_ref <> 'froegigfmpmvtecztfbf'
     OR p_source_schema NOT IN ('public','midad_private','cron')
     OR p_source_table !~ '^[a-zA-Z0-9_]+$'
     OR p_chunk_index < 0
     OR p_row_count < 1
     OR p_plaintext_sha256 !~ '^[0-9a-f]{64}$'
     OR p_ciphertext_sha256 !~ '^[0-9a-f]{64}$'
     OR p_ciphertext_base64 IS NULL
     OR length(p_ciphertext_base64) > 1600000 THEN
    RAISE EXCEPTION 'archive_ingest_invalid_payload' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_batch
  FROM midad_ops.archive_batches
  WHERE archive_id = p_archive_id
    AND source_project_ref = p_source_project_ref
    AND source_schema = p_source_schema
    AND source_table = p_source_table
    AND state = 'RECEIVING';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'archive_batch_not_receiving' USING ERRCODE = '23514';
  END IF;

  v_ciphertext := pg_catalog.decode(p_ciphertext_base64, 'base64');
  IF encode(extensions.digest(v_ciphertext, 'sha256'), 'hex') <> p_ciphertext_sha256 THEN
    RAISE EXCEPTION 'archive_ciphertext_checksum_mismatch' USING ERRCODE = '22000';
  END IF;

  INSERT INTO midad_ops.archive_chunks (
    archive_id, chunk_index, row_count, first_record_key, last_record_key,
    plaintext_sha256, ciphertext_sha256, ciphertext, byte_length
  ) VALUES (
    p_archive_id, p_chunk_index, p_row_count, p_first_record_key, p_last_record_key,
    p_plaintext_sha256, p_ciphertext_sha256, v_ciphertext, octet_length(v_ciphertext)
  )
  ON CONFLICT (archive_id, chunk_index) DO NOTHING
  RETURNING id INTO v_chunk_id;

  IF v_chunk_id IS NULL THEN
    SELECT id INTO v_chunk_id
    FROM midad_ops.archive_chunks
    WHERE archive_id = p_archive_id
      AND chunk_index = p_chunk_index
      AND ciphertext_sha256 = p_ciphertext_sha256
      AND plaintext_sha256 = p_plaintext_sha256
      AND row_count = p_row_count;

    IF v_chunk_id IS NULL THEN
      RAISE EXCEPTION 'archive_chunk_conflict' USING ERRCODE = '23505';
    END IF;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'stored', true,
    'chunk_id', v_chunk_id,
    'archive_id', p_archive_id,
    'chunk_index', p_chunk_index,
    'row_count', p_row_count,
    'ciphertext_bytes', octet_length(v_ciphertext),
    'ciphertext_sha256', p_ciphertext_sha256
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.midad_archive_ingest(
  text,uuid,text,text,text,integer,integer,text,text,text,text,text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.midad_archive_ingest(
  text,uuid,text,text,text,integer,integer,text,text,text,text,text
) TO anon;
