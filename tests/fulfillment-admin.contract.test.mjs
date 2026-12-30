import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const admin = await readFile(new URL('../supabase/functions/midad_fulfillment_admin/index.ts', import.meta.url), 'utf8');
const allowedOrigin = 'https://btkxsrqjgriaafzsacei.supabase.co';

test('fulfillment admin API allows only the same-origin control console', () => {
  assert.match(admin, new RegExp('const ALLOWED_ORIGIN = "' + allowedOrigin.replaceAll('.', '\\\\.') + '"'));
  assert.match(admin, /req\.headers\.get\("origin"\)/);
  assert.match(admin, /origin && origin !== ALLOWED_ORIGIN/);
  assert.match(admin, /"access-control-allow-origin": ALLOWED_ORIGIN/);
  assert.match(admin, /"vary": "Origin"/);
  assert.doesNotMatch(admin, /access-control-allow-origin["']?\s*:\s*["']\*["']/i);
});

test('fulfillment admin retains JWT identity and admin app-metadata authorization', () => {
  assert.match(admin, /db\.auth\.getUser\(match\[1\]\)/);
  assert.match(admin, /user\.app_metadata\?\.midad_role !== "admin"/);
  assert.match(admin, /"cache-control": "no-store"/);
});

test('preflight rejects foreign origins and allows the console origin', () => {
  assert.match(admin, /req\.method === "OPTIONS"/);
  assert.match(admin, /origin !== ALLOWED_ORIGIN/);
  assert.match(admin, /access-control-allow-methods/);
});
