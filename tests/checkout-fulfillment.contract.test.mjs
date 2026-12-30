import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const payment = await readFile(new URL('../supabase/functions/midad_payment_intents/index.ts', import.meta.url), 'utf8');
const intake = await readFile(new URL('../supabase/functions/midad_customer_intake/index.ts', import.meta.url), 'utf8');

test('payment intents function keeps issuer creation behind server-side authorization', () => {
  assert.match(payment, /Deno\.env\.get\("SUPABASE_SERVICE_ROLE_KEY"\)/);
  assert.match(payment, /x-midad-issuer-key/);
  assert.match(payment, /midad_authorize_payment_issuer/);
  assert.match(payment, /if \(authError \|\| authorized !== true\)/);
  assert.match(payment, /randomToken\(\)/);
  assert.match(payment, /public_token_hash: tokenHash/);
});

test('hosted checkout validates opaque tokens and only reveals the intake form after verified PAID status', () => {
  assert.match(payment, /if \(!\/\^\[a-f0-9\]\{64\}\$\//);
  assert.match(payment, /body\.action === "status"/);
  assert.match(payment, /eq\("public_token_hash", hash\)/);
  assert.match(payment, /x\.status==="PAID"/);
  assert.match(payment, /connect-src 'self' https:\/\/btkxsrqjgriaafzsacei\.supabase\.co/);
  assert.match(payment, /functions\/v1\/midad_customer_intake/);
});

test('only the supported diagnostic product is priced and described by the payment function', () => {
  assert.match(payment, /single-path-checkout-diagnostic-v1/);
  assert.match(payment, /amount: "5\.00"/);
  assert.match(payment, /No account access or handling of customer funds/);
  assert.doesNotMatch(payment, /lead-recovery-starter-v1|miner-microscope-v1|bug-fix-sprint-v1/);
});

test('customer intake validates bounded input and hashes the status token before database lookup', () => {
  assert.match(intake, /validHttpsUrl/);
  assert.match(intake, /issue\.length < 20/);
  assert.match(intake, /issue\.length > 4000/);
  assert.match(intake, /outcome\.length < 10/);
  assert.match(intake, /evidence\.length > 8000/);
  assert.match(intake, /SHA-256/);
  assert.match(intake, /midad_submit_fulfillment_intake/);
  assert.match(intake, /submission_locked/);
  assert.doesNotMatch(intake, /fetch\(checkoutUrl/);
});

test('customer intake never accepts secrets or attachments through a file-upload path', () => {
  assert.match(payment, /Do not submit passwords, private keys, API keys, card data, or recovery phrases/);
  assert.match(intake, /Evidence must be sanitized by the customer/);
  assert.match(intake, /never fetches URLs or opens attachments/);
  assert.doesNotMatch(intake, /SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*["'][^"']+/);
});

test('customer intake exposes CORS only to the production GitHub Pages origin', () => {
  assert.match(intake, /const ALLOWED_ORIGIN = "https:\/\/sirahwaz\.github\.io"/);
  assert.match(intake, /req\.headers\.get\("origin"\) !== ALLOWED_ORIGIN/);
  assert.match(intake, /access-control-allow-origin.*https:\/\/sirahwaz\.github\.io/);
  assert.match(intake, /vary.*Origin/i);
  assert.doesNotMatch(intake, /access-control-allow-origin.*\*/i);
});
