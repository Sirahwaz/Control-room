import test from 'node:test';
import assert from 'node:assert/strict';

const base = 'https://btkxsrqjgriaafzsacei.supabase.co/functions/v1';

test('fulfillment console is public shell only and has noindex/no-store headers', async () => {
  const response = await fetch(base + '/midad_fulfillment_console');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') || '', /text\/html/i);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.match(response.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
  const html = await response.text();
  assert.match(html, /MIDAD Fulfillment Control/);
  assert.match(html, /noindex,nofollow/);
  assert.match(html, /Operator sign-in/);
  assert.doesNotMatch(html, /service_role|SUPABASE_SERVICE_ROLE_KEY/i);
});

test('fulfillment admin API rejects requests without an authenticated JWT', async () => {
  const response = await fetch(base + '/midad_fulfillment_admin', {
    headers: { apikey: 'sb_publishable_LXLa_-vu4W2Ynpk8497e_w_R3gBDQPK' }
  });
  assert.equal(response.status, 401);
});
