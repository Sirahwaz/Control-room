import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = readFileSync(new URL('../midad-card-app/config.js', import.meta.url), 'utf8');
const apiUrl = config.match(/customerApiUrl:\s*"([^"]+)"/)?.[1];
const publishableKey = config.match(/publishableKey:\s*"([^"]+)"/)?.[1];

test('deployed MIDAD Card customer API rejects unauthenticated requests without returning customer data', async () => {
  assert.ok(apiUrl, 'customer API URL must be configured');
  assert.ok(publishableKey?.startsWith('sb_publishable_'), 'only the public publishable key is used');
  const response = await fetch(apiUrl, {
    method: 'GET',
    headers: { apikey: publishableKey },
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.text();
  assert.equal(response.status, 401, 'unauthenticated requests must fail closed');
  assert.doesNotMatch(body, /"accounts"|"activity"|owner_user_id|provider_card_ref/i);
});
