import test from 'node:test';
import assert from 'node:assert/strict';

const base = 'https://btkxsrqjgriaafzsacei.supabase.co/functions/v1';

test('fulfillment console serves the expected HTML control shell', async () => {
  const response = await fetch(base + '/midad_fulfillment_console');
  const html = await response.text();
  console.log('console_response', JSON.stringify({
    status: response.status,
    headers: Object.fromEntries(response.headers.entries()),
    prefix: html.slice(0, 100),
    length: html.length
  }));
  assert.equal(response.status, 200);
  assert.match(html, /<!doctype html>/i);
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
