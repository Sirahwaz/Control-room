import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = readFileSync(
  new URL('../../../../.github/workflows/midad-continuity-cloudflare-deploy.yml', import.meta.url),
  'utf8',
);

test('Cloudflare deploy requires, validates and installs the complete Vault keyring', () => {
  assert.ok(
    workflow.includes('MIDAD_VAULT_KEYRING_JSON: ${{ secrets.MIDAD_VAULT_KEYRING_JSON }}'),
    'the protected environment keyring secret must be mapped into the deploy job',
  );
  assert.ok(
    workflow.includes('MIDAD_VAULT_ACTIVE_KEY_VERSION: ${{ secrets.MIDAD_VAULT_ACTIVE_KEY_VERSION }}'),
    'the protected environment active key version must be mapped into the deploy job',
  );
  assert.ok(
    workflow.includes('-z "$MIDAD_VAULT_KEYRING_JSON"') &&
      workflow.includes('-z "$MIDAD_VAULT_ACTIVE_KEY_VERSION"'),
    'deployment must fail closed when either Vault key setting is missing',
  );
  assert.ok(
    workflow.includes('readVaultKeyring(process.env)'),
    'the deployment preflight must validate JSON, key lengths and active key version with the production parser',
  );
  assert.ok(
    workflow.includes('MIDAD_VAULT_KEYRING_JSON: process.env.MIDAD_VAULT_KEYRING_JSON'),
    'the validated Vault keyring must be installed as a Worker secret',
  );
  assert.ok(
    workflow.includes('MIDAD_VAULT_ACTIVE_KEY_VERSION: process.env.MIDAD_VAULT_ACTIVE_KEY_VERSION'),
    'the active Vault key version must be installed as a Worker secret',
  );
});


test('Cloudflare production deployment cannot run automatically on push or pull request', () => {
  assert.doesNotMatch(
    workflow,
    /^  push:\n[\s\S]*?(?=^  pull_request:)/m,
    'production deployment must not be triggered by a push to main',
  );
  assert.match(
    workflow,
    /deploy:\n\s+if: github\.event_name == 'workflow_dispatch' && inputs\.operation == 'deploy'/,
    'production deployment must require an explicit manual deploy dispatch',
  );
  assert.doesNotMatch(
    workflow,
    /github\.event_name == 'push'/,
    'a merge must never bypass the manual deployment confirmation gate',
  );
});


test('Continuity deployment targets the established MIDAD production environment', () => {
  assert.match(
    workflow,
    /^\s+environment: midad-cloudflare-production$/m,
    'Continuity must use the existing protected production environment',
  );
  assert.doesNotMatch(
    workflow,
    /^\s+environment: cloudflare-production$/m,
    'do not silently target a different environment with missing secrets',
  );
});
