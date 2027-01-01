import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const configPath = new URL('../.devcontainer/devcontainer.json', import.meta.url);

test('Codespaces devcontainer provides the pinned MIDAD engineering toolchain', () => {
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  assert.equal(config.image, 'mcr.microsoft.com/devcontainers/base:ubuntu-24.04');
  assert.equal(config.features['ghcr.io/devcontainers/features/node:1'].version, '22');
  assert.equal(config.features['ghcr.io/devcontainers/features/python:1'].version, '3.12');
  assert.ok(config.features['ghcr.io/devcontainers/features/deno:1']);
  assert.ok(config.features['ghcr.io/devcontainers/features/github-cli:1']);
});

test('Codespaces configuration does not expose ports or embed credentials', () => {
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  assert.deepEqual(config.forwardPorts ?? [], []);
  assert.equal(config.privileged, undefined);
  assert.equal(config.mounts, undefined);
  assert.equal(config.secrets, undefined);
  assert.equal(config.containerEnv, undefined);
});
