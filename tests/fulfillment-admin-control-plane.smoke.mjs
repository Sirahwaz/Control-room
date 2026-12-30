import test from 'node:test';
import assert from 'node:assert/strict';

const base = 'https://btkxsrqjgriaafzsacei.supabase.co/functions/v1';
const origin = 'https://btkxsrqjgriaafzsacei.supabase.co';
const key = 'sb_publishable_LXLa_-vu4W2Ynpk8497e_w_R3gBDQPK';

test('fulfillment console serves the expected HTML control shell', async () => {
  const response = await fetch(base + '/midad_fulfillment_console');
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /MIDAD Fulfillment Control/);
  assert.match(html, /noindex,nofollow/);
  assert.match(html, /Operator sign-in/);
  assert.doesNotMatch(html, /service_role|SUPABASE_SERVICE_ROLE_KEY/i);
});

test('fulfillment admin allows same-origin preflight with exact CORS response', async () => {
  const response = await fetch(base + '/midad_fulfillment_admin', {
    method: 'OPTIONS',
    headers: {
      origin,
      'access-control-request-method': 'POST',
      'access-control-request-headers': 'authorization,content-type,apikey'
    }
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  const vary = (response.headers.get('vary') || '').split(',').map(v => v.trim().toLowerCase());
  assert.ok(vary.includes('origin'), 'Vary must include Origin');
});

test('fulfillment admin rejects a foreign-origin preflight', async () => {
  const response = await fetch(base + '/midad_fulfillment_admin', {
    method: 'OPTIONS',
    headers: {
      origin: 'https://attacker.invalid',
      'access-control-request-method': 'POST'
    }
  });
  assert.equal(response.status, 403);
  assert.notEqual(response.headers.get('access-control-allow-origin'), '*');
});

test('fulfillment admin rejects requests without an authenticated JWT', async () => {
  const response = await fetch(base + '/midad_fulfillment_admin', {
    headers: { apikey: key, origin }
  });
  assert.equal(response.status, 401);
});
