import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const contract = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../../architecture/governance/manifest.json', import.meta.url), 'utf8'));

test('Sentinel has its own Arabic RTL app shell and does not import the legacy cockpit bundle', () => {
  assert.match(html, /<html lang="ar" dir="rtl">/);
  assert.match(html, /MIDAD SENTINEL/);
  assert.match(html, /id="sentinel-app"/);
  assert.doesNotMatch(html, /midad-control-v2\.js|midad-fix-v1\.js|midad-human-bridge-control\.js/);
});

test('Sentinel starts disconnected and never points at the retired legacy Supabase project', () => {
  assert.match(html, /NOT_CONFIGURED/);
  assert.doesNotMatch(html, /froegigfmpmvtecztfbf/);
  assert.doesNotMatch(html, /service_role|SUPABASE_SERVICE_ROLE_KEY|sk-[A-Za-z0-9]{16,}/i);
  assert.doesNotMatch(html, /localStorage|sessionStorage|document\.cookie/i);
});

test('Sentinel exposes isolated domain navigation and explicit operational states', () => {
  for (const id of ['overview', 'fraud', 'revenue', 'cards', 'payments', 'ledger', 'redlab', 'integrations']) {
    assert.match(html, new RegExp('data-view="' + id + '"'));
  }
  assert.match(html, /VERIFIED|INFERRED|PENDING|BLOCKED|FAILED/);
});

test('integration contract preserves shared services through versioned APIs, not direct cross-room DOM coupling', () => {
  assert.match(contract, /Shared Backend/);
  assert.match(contract, /\/api\/v1\/sentinel/);
  assert.match(contract, /MIDAD Control Room/);
  assert.match(contract, /no direct DOM imports/i);
  assert.match(contract, /no production schema migration/i);
});

test('Sentinel is registered as an isolated experimental domain in architecture governance', () => {
  const module = manifest.modules.find(item => item.id === 'midad-sentinel-control-room');
  assert.ok(module);
  assert.deepEqual(module.paths, ['sentinel/']);
  assert.equal(module.status, 'experimental');
});
