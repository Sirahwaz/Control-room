import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migrationPath = new URL("../supabase/migrations/20261230103000_restrict_archive_ingest_execute.sql", import.meta.url);

test("archive ingest RPC is not executable by public API roles", async () => {
  const sql = await readFile(migrationPath, "utf8");
  const signature = String.raw`public.midad_archive_ingest(text, uuid, text, text, text, integer, integer, text, text, text, text, text)`;

  assert.match(sql, new RegExp(String.raw`REVOKE ALL ON FUNCTION ${signature.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} FROM PUBLIC`, "i"));
  assert.match(sql, new RegExp(String.raw`REVOKE ALL ON FUNCTION ${signature.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} FROM anon, authenticated`, "i"));
  assert.match(sql, new RegExp(String.raw`GRANT EXECUTE ON FUNCTION ${signature.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} TO service_role`, "i"));
});

test("archive ingest hardening is scoped to the existing RPC", async () => {
  const sql = await readFile(migrationPath, "utf8");
  assert.doesNotMatch(sql, /ALTER DEFAULT PRIVILEGES/i);
  assert.doesNotMatch(sql, /DROP FUNCTION|CREATE OR REPLACE FUNCTION/i);
});
