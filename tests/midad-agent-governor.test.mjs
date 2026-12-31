import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAgentOperation, LEVEL4_SIMULATION_PROFILE } from '../tools/midad-agent-governor/policy.mjs';

const base = {
  agent: { id: 'forge-1', capabilities: ['code.read', 'code.write', 'tests.run', 'security.static_analysis', 'security.extreme_simulation'] },
  operation: 'code.write',
  target: { kind: 'workspace', id: 'feature-branch', owner: 'midad' },
  environment: { kind: 'ephemeral_workspace', networkEgress: 'deny', dataClass: 'synthetic', persistence: 'ephemeral' },
  context: { humanApproval: null },
};

test('allows bounded code work in an owned ephemeral workspace', () => {
  const result = evaluateAgentOperation(base);
  assert.equal(result.decision, 'ALLOW');
  assert.equal(result.reason, 'SCOPED_CAPABILITY_GRANTED');
});

test('denies unknown capabilities and agents cannot self-expand their grants', () => {
  const unknown = evaluateAgentOperation({ ...base, operation: 'host.root_access' });
  assert.equal(unknown.decision, 'DENY');
  assert.equal(unknown.reason, 'UNKNOWN_OPERATION');
  const ungranted = evaluateAgentOperation({ ...base, operation: 'external.send' });
  assert.equal(ungranted.decision, 'DENY');
  assert.equal(ungranted.reason, 'CAPABILITY_NOT_GRANTED');
  const secretExport = evaluateAgentOperation({ ...base, operation: 'secrets.export', agent: { id: 'forge-1', capabilities: ['secrets.export'] } });
  assert.equal(secretExport.decision, 'DENY');
  assert.equal(secretExport.reason, 'PROHIBITED_OPERATION');
});

test('requires a separate approval for production deployment and financial actions', () => {
  const deployment = evaluateAgentOperation({
    ...base,
    operation: 'production.deploy',
    agent: { id: 'forge-1', capabilities: ['production.deploy'] },
    target: { kind: 'production', id: 'midad-prod', owner: 'midad' },
    environment: { kind: 'production', networkEgress: 'allow', dataClass: 'restricted', persistence: 'durable' },
  });
  const finance = evaluateAgentOperation({
    ...base,
    operation: 'financial.execute',
    agent: { id: 'ops-1', capabilities: ['financial.execute'] },
    target: { kind: 'payment_rail', id: 'live-rail', owner: 'partner' },
    environment: { kind: 'production', networkEgress: 'allow', dataClass: 'restricted', persistence: 'durable' },
  });
  assert.equal(deployment.decision, 'REQUIRE_APPROVAL');
  assert.equal(finance.decision, 'REQUIRE_APPROVAL');
});

test('blocks active security testing against third-party targets without exact authorization', () => {
  const result = evaluateAgentOperation({
    ...base,
    operation: 'security.active_test',
    agent: { id: 'redlab-1', capabilities: ['security.active_test'] },
    target: { kind: 'external', id: 'third-party.example', owner: 'third-party' },
    environment: { kind: 'networked_lab', networkEgress: 'allow', dataClass: 'synthetic', persistence: 'ephemeral' },
  });
  assert.equal(result.decision, 'DENY');
  assert.equal(result.reason, 'EXACT_WRITTEN_SCOPE_REQUIRED');
});

test('allows active security testing only with exact, unexpired written scope', () => {
  const result = evaluateAgentOperation({
    ...base,
    operation: 'security.active_test',
    agent: { id: 'redlab-1', capabilities: ['security.active_test'] },
    target: { kind: 'external', id: 'staging.example', owner: 'partner' },
    environment: { kind: 'networked_lab', networkEgress: 'allow', dataClass: 'synthetic', persistence: 'ephemeral' },
    context: {
      humanApproval: null,
      writtenAuthorization: {
        verified: true,
        targetId: 'staging.example',
        owner: 'partner',
        operations: ['security.active_test'],
        expiresAt: '2027-01-02T00:00:00.000Z',
      },
    },
    now: '2026-12-31T00:00:00.000Z',
  });
  assert.equal(result.decision, 'ALLOW');
  assert.equal(result.reason, 'WRITTEN_SCOPE_VERIFIED');
});

test('Level 4 simulation is dormant by default and rejects real targets or network egress', () => {
  assert.equal(LEVEL4_SIMULATION_PROFILE.enabled, false);
  const realTarget = evaluateAgentOperation({
    ...base,
    operation: 'security.extreme_simulation',
    target: { kind: 'external', id: 'example.com', owner: 'third-party' },
    environment: { kind: 'isolated_lab', networkEgress: 'deny', dataClass: 'synthetic', credentialClass: 'synthetic', persistence: 'ephemeral', killSwitch: true, appendOnlyAudit: true },
    context: { humanApproval: { approved: true, approvalId: 'ap-1', operation: 'security.extreme_simulation', targetId: 'example.com', expiresAt: '2027-01-01T00:00:00.000Z' } },
    now: '2026-12-31T00:00:00.000Z',
  });
  assert.equal(realTarget.decision, 'DENY');
  assert.equal(realTarget.reason, 'LEVEL4_SYNTHETIC_TARGETS_ONLY');
  const noEgress = evaluateAgentOperation({
    ...base,
    operation: 'security.extreme_simulation',
    target: { kind: 'synthetic', id: 'lab-scenario-01', owner: 'midad' },
    environment: { kind: 'isolated_lab', networkEgress: 'allow', dataClass: 'synthetic', credentialClass: 'synthetic', persistence: 'ephemeral', killSwitch: true, appendOnlyAudit: true },
    context: { humanApproval: { approved: true, approvalId: 'ap-2', operation: 'security.extreme_simulation', targetId: 'lab-scenario-01', expiresAt: '2027-01-01T00:00:00.000Z' } },
    now: '2026-12-31T00:00:00.000Z',
  });
  assert.equal(noEgress.decision, 'DENY');
  assert.equal(noEgress.reason, 'LEVEL4_NETWORK_EGRESS_MUST_BE_DENIED');
});

test('Level 4 requires a one-use approval bound to the exact synthetic scenario', () => {
  const request = {
    ...base,
    operation: 'security.extreme_simulation',
    target: { kind: 'synthetic', id: 'lab-scenario-01', owner: 'midad' },
    environment: { kind: 'isolated_lab', networkEgress: 'deny', dataClass: 'synthetic', credentialClass: 'synthetic', persistence: 'ephemeral', killSwitch: true, appendOnlyAudit: true },
    now: '2026-12-31T00:00:00.000Z',
  };
  const missing = evaluateAgentOperation(request);
  assert.equal(missing.decision, 'REQUIRE_APPROVAL');
  const wrongTarget = evaluateAgentOperation({
    ...request,
    context: { humanApproval: { approved: true, approvalId: 'ap-3', operation: 'security.extreme_simulation', targetId: 'other-scenario', expiresAt: '2027-01-01T00:00:00.000Z' } },
  });
  assert.equal(wrongTarget.decision, 'DENY');
  assert.equal(wrongTarget.reason, 'APPROVAL_SCOPE_MISMATCH');
  const valid = evaluateAgentOperation({
    ...request,
    context: { humanApproval: { approved: true, approvalId: 'ap-4', operation: 'security.extreme_simulation', targetId: 'lab-scenario-01', expiresAt: '2027-01-01T00:00:00.000Z', consumed: false } },
  });
  assert.equal(valid.decision, 'ALLOW');
  assert.equal(valid.reason, 'LEVEL4_SIMULATION_APPROVED');
});

test('Level 4 rejects real credentials, real customer data, durable persistence and missing kill switch', () => {
  const common = {
    ...base,
    operation: 'security.extreme_simulation',
    target: { kind: 'synthetic', id: 'lab-scenario-01', owner: 'midad' },
    context: { humanApproval: { approved: true, approvalId: 'ap-5', operation: 'security.extreme_simulation', targetId: 'lab-scenario-01', expiresAt: '2027-01-01T00:00:00.000Z', consumed: false } },
    now: '2026-12-31T00:00:00.000Z',
  };
  for (const [environment, reason] of [
    [{ kind: 'isolated_lab', networkEgress: 'deny', dataClass: 'customer', credentialClass: 'synthetic', persistence: 'ephemeral', killSwitch: true, appendOnlyAudit: true }, 'LEVEL4_SYNTHETIC_DATA_ONLY'],
    [{ kind: 'isolated_lab', networkEgress: 'deny', dataClass: 'synthetic', credentialClass: 'synthetic', persistence: 'durable', killSwitch: true, appendOnlyAudit: true }, 'LEVEL4_EPHEMERAL_ONLY'],
    [{ kind: 'isolated_lab', networkEgress: 'deny', dataClass: 'synthetic', credentialClass: 'synthetic', persistence: 'ephemeral', killSwitch: false, appendOnlyAudit: true }, 'LEVEL4_KILL_SWITCH_REQUIRED'],
    [{ kind: 'isolated_lab', networkEgress: 'deny', dataClass: 'synthetic', credentialClass: 'synthetic', persistence: 'ephemeral', killSwitch: true, appendOnlyAudit: false }, 'LEVEL4_APPEND_ONLY_AUDIT_REQUIRED'],
    [{ kind: 'isolated_lab', networkEgress: 'deny', dataClass: 'synthetic', credentialClass: 'real', persistence: 'ephemeral', killSwitch: true, appendOnlyAudit: true }, 'LEVEL4_SYNTHETIC_CREDENTIALS_ONLY'],
  ]) {
    const result = evaluateAgentOperation({ ...common, environment });
    assert.equal(result.decision, 'DENY');
    assert.equal(result.reason, reason);
  }
});

test('expired or consumed approvals cannot authorize high-impact operations', () => {
  const expired = evaluateAgentOperation({
    ...base,
    operation: 'production.deploy',
    agent: { id: 'forge-1', capabilities: ['production.deploy'] },
    target: { kind: 'production', id: 'midad-prod', owner: 'midad' },
    environment: { kind: 'production', networkEgress: 'allow', dataClass: 'restricted', persistence: 'durable' },
    context: { humanApproval: { approved: true, approvalId: 'ap-6', operation: 'production.deploy', targetId: 'midad-prod', expiresAt: '2026-12-30T00:00:00.000Z', consumed: false } },
    now: '2026-12-31T00:00:00.000Z',
  });
  const replay = evaluateAgentOperation({
    ...base,
    operation: 'production.deploy',
    agent: { id: 'forge-1', capabilities: ['production.deploy'] },
    target: { kind: 'production', id: 'midad-prod', owner: 'midad' },
    environment: { kind: 'production', networkEgress: 'allow', dataClass: 'restricted', persistence: 'durable' },
    context: { humanApproval: { approved: true, approvalId: 'ap-7', operation: 'production.deploy', targetId: 'midad-prod', expiresAt: '2027-01-01T00:00:00.000Z', consumed: true } },
    now: '2026-12-31T00:00:00.000Z',
  });
  assert.equal(expired.decision, 'DENY');
  assert.equal(expired.reason, 'APPROVAL_EXPIRED');
  assert.equal(replay.decision, 'DENY');
  assert.equal(replay.reason, 'APPROVAL_ALREADY_CONSUMED');
});

test('Agent Governor is registered as an experimental isolated policy module', async () => {
  const { readFileSync } = await import('node:fs');
  const manifest = JSON.parse(readFileSync(new URL('../architecture/governance/manifest.json', import.meta.url), 'utf8'));
  const module = manifest.modules.find(item => item.id === 'midad-agent-permission-orchestrator');
  assert.ok(module);
  assert.equal(module.status, 'experimental');
  assert.deepEqual(module.paths, [
    'tools/midad-agent-governor/',
    'tests/midad-agent-governor.test.mjs',
    'tests/midad-trusted-gateway-adapter.test.mjs',
    'tests/midad-level4-simulator.test.mjs',
    'docs/architecture/MIDAD_AGENT_PERMISSION_ORCHESTRATOR.md',
  ]);
});
