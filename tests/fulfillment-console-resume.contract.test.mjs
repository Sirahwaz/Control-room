import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../supabase/functions/midad_fulfillment_console/index.ts', import.meta.url), 'utf8');

test('console renders Resume only for ON_HOLD jobs', () => {
  assert.match(source, /j\.status===\\?"ON_HOLD\\?"\)actionButton\(actions,\\?"Resume work\\?",\\?"resume\\?"/);
});
test('resume prompts for a reason and enforces the backend length range', () => {
  assert.match(source, /action===\\?"resume\\?"\?\\?"Reason for resuming this job/);
  assert.match(source, /note\.trim\(\)\.length<8/);
  assert.match(source, /note\.trim\(\)\.length>2000/);
  assert.match(source, /action,job_id:parent\.dataset\.jobId/);
});

// CI coverage: console-only resume action.

test('console PAGE is a valid single JavaScript string literal', () => {
  const match = source.match(/^const PAGE = ("(?:\\\\.|[^"\\\\])*");$/m);
  assert.ok(match, 'PAGE must be a valid single-line JavaScript string literal');
  const page = JSON.parse(match[1]);
  assert.match(page, /Resume work/);
});
