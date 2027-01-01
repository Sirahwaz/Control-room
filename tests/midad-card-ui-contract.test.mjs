import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../midad-card-app/', import.meta.url);
const read = (name) => readFileSync(new URL(name, root), 'utf8');

test('MIDAD Card is a standalone customer application, not the legacy Control Room', () => {
  const html = read('index.html');
  assert.match(html, /MIDAD Card/i);
  assert.match(html, /styles\.css/);
  assert.match(html, /app\.js/);
  assert.doesNotMatch(html, /midad-control-v2|midad-cockpit|control-room/i);
});

test('the demo fallback is explicit and live data is read only', () => {
  const html = read('index.html');
  const js = read('app.js');
  assert.match(html, /DEMO DATA|DEMO MODE/i);
  assert.match(html, /not issued|not yet issued|preview/i);
  assert.match(js, /DEMO_MODE\s*=\s*true/);
  assert.match(js, /fetch\(config\.customerApiUrl/);
  assert.doesNotMatch(js, /XMLHttpRequest|supabase\.from/);
});

test('the UI never collects or displays raw card credentials', () => {
  const html = read('index.html');
  const js = read('app.js');
  for (const forbidden of [/\bCVV\b/i, /\bCVC\b/i, /\bPIN\b/i, /cardNumber/i, /full\s+card\s+number/i]) {
    assert.doesNotMatch(html, forbidden);
    assert.doesNotMatch(js, forbidden);
  }
  assert.match(html, /••••/);
});

test('credit is visible as a future program and cannot be activated in the demo', () => {
  const html = read('index.html');
  const js = read('app.js');
  assert.match(html, /Credit/i);
  assert.match(html, /licensed|partner|coming soon/i);
  assert.match(js, /CREDIT_DISABLED/);
});

test('the app exposes core customer navigation and accessible controls', () => {
  const html = read('index.html');
  const js = read('app.js');
  for (const section of ['Overview', 'Cards', 'Activity', 'Security', 'Settings']) {
    assert.match(html, new RegExp(section, 'i'));
  }
  assert.match(html, /aria-label=/);
  assert.match(js, /addEventListener/);
});

test('standalone app assets exist and the JavaScript parses', () => {
  assert.equal(existsSync(new URL('index.html', root)), true);
  assert.equal(existsSync(new URL('styles.css', root)), true);
  assert.doesNotThrow(() => new Function(read('app.js')));
});

test('the standalone app has explicit architecture ownership', () => {
  const manifest = JSON.parse(readFileSync(new URL('../architecture/governance/manifest.json', import.meta.url), 'utf8'));
  const module = manifest.modules.find((entry) => entry.id === 'midad-card-customer-app');
  assert.ok(module, 'MIDAD Card customer app must have a module owner');
  assert.ok(module.paths.includes('midad-card-app/'));
  assert.ok(manifest.policy.managedRoots.includes('midad-card-app/'));
  assert.equal(module.status, 'experimental');
});

test('customer sign-in uses only the public publishable key and the read-only customer API', () => {
  const html = read('index.html');
  const js = read('app.js');
  const config = read('config.js');
  assert.match(html, /id="signin-form"/);
  assert.match(html, /supabase-js@2\.121\.0/);
  assert.match(js, /signInWithPassword/);
  assert.match(js, /customerApiUrl/);
  assert.match(config, /midad_card_customer_api/);
  assert.match(js, /Authorization/);
  assert.match(js, /signOut/);
  assert.doesNotMatch(js, /supabase\.from\s*\(/);
  assert.doesNotMatch(js, /midad_card_(?:authorize|capture|reverse|post_journal)/);
  assert.match(config, /sb_publishable_/);
  assert.doesNotMatch(config, /sb_secret_|service_role|SUPABASE_SERVICE_ROLE_KEY/i);
});

test('sign-out removes customer data from the DOM and restores synthetic demo fixtures', () => {
  const js = read('app.js');
  assert.match(js, /const DEMO_ACTIVITY\s*=/);
  assert.match(js, /customerSession\s*=\s*null/);
  assert.match(js, /lastLoadedAccessToken\s*=\s*""/);
  assert.match(js, /renderActivityList\(\$\("#overview-activity-list"\),\s*DEMO_ACTIVITY\)/);
  assert.match(js, /renderActivityList\(\$\("#activity-history-list"\),\s*DEMO_ACTIVITY\)/);
  assert.match(js, /\.vc-number.*••••.*4821/);
});
