import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(new URL('../supabase/migrations/20261230040000_serialize_fulfillment_intake.sql', import.meta.url), 'utf8');

test('fulfillment intake serializes concurrent submissions by locking the job row', () => {
  const jobLookup = migration.match(/select \* into v_job[\s\S]*?where payment_intent_id = v_intent\.id[\s\S]*?;/i);
  assert.ok(jobLookup, 'job lookup must exist');
  assert.match(jobLookup[0], /for update/i, 'job row must be locked before state is evaluated');
});

test('a concurrent retry with identical payload returns already_submitted after acquiring the job lock', () => {
  assert.match(migration, /if v_job\.status = 'READY_FOR_REVIEW' then[\s\S]*?v_existing\.checkout_url = p_checkout_url[\s\S]*?return jsonb_build_object\('ok',true,'state','already_submitted'/i);
});

test('unique submission constraint remains the final duplicate-write guard', () => {
  assert.match(migration, /on conflict \(job_id\) do nothing/i);
  assert.match(migration, /if v_submission_id is null then[\s\S]*?submission_locked/i);
});
