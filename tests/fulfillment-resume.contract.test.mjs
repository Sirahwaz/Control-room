import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const admin = await readFile(new URL('../supabase/functions/midad_fulfillment_admin/index.ts', import.meta.url), 'utf8');
const migration = await readFile(new URL('../supabase/migrations/20261230080000_add_fulfillment_resume_action.sql', import.meta.url), 'utf8');

test('resume is an explicit admin API action and requires a reason', () => {
  assert.match(admin, /\["start","deliver","hold","resume"\]/);
  assert.match(admin, /action==="resume"/);
  assert.match(admin, /note\.length<8/);
  assert.match(admin, /midad_admin_transition_fulfillment/);
});

test('database resume transition locks the job and permits only ON_HOLD to IN_PROGRESS', () => {
  assert.match(migration, /for update/i);
  assert.match(migration, /p_action = 'resume' and v_from = 'ON_HOLD'/);
  assert.match(migration, /v_to := 'IN_PROGRESS'; v_event := 'RESUMED'/);
  assert.match(migration, /invalid_state_transition/);
  assert.match(migration, /insert into public\.midad_fulfillment_events/);
});

test('resume function remains service-role only with hardened search_path', () => {
  assert.match(migration, /security definer/i);
  assert.match(migration, /set search_path = ''/i);
  assert.match(migration, /revoke all on function public\.midad_admin_transition_fulfillment\(uuid,text,uuid,text\) from public, anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.midad_admin_transition_fulfillment\(uuid,text,uuid,text\) to service_role/i);
});
