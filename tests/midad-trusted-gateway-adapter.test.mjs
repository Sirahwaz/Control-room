import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareAgentOperation, finalizeApprovedOperation } from '../tools/midad-agent-governor/trusted-gateway-adapter.mjs';

const base = {
  operation: 'code.read',
  taskId: 'task-001',
  agent: { id: 'forge-1', ownerId: 'owner-1', capabilities: ['code.read', 'production.deploy'] },
  grant: {
    id: 'grant-001', status: 'active', ownerId: 'owner-1', agentId: 'forge-1',
    capabilities: ['code.read', 'production.deploy'],
    targetIds: ['repo-main', 'midad-prod'],
    expiresAt: '2027-01-02T00:00:00.000Z', revokedAt: null,
  },
  target: { kind: 'owned_artifact', id: 'repo-main', owner: 'midad' },
  environment: { kind: 'ephemeral_workspace', networkEgress: 'deny', dataClass: 'internal', persistence: 'ephemeral' },
  now: '2026-12-31T00:00:00.000Z',
};

test('denies missing trusted identity or grant', () => {
  assert.equal(prepareAgentOperation({ ...base, agent: null }).decision, 'DENY');
  assert.equal(prepareAgentOperation({ ...base, grant: null }).decision, 'DENY');
});

test('denies grants bound to another owner or agent', () => {
  assert.equal(prepareAgentOperation({ ...base, grant: { ...base.grant, ownerId: 'owner-2' } }).reason, 'GRANT_IDENTITY_MISMATCH');
  assert.equal(prepareAgentOperation({ ...base, grant: { ...base.grant, agentId: 'other-agent' } }).reason, 'GRANT_IDENTITY_MISMATCH');
});

test('denies expired or revoked grants', () => {
  assert.equal(prepareAgentOperation({ ...base, grant: { ...base.grant, expiresAt: '2026-12-30T00:00:00.000Z' } }).reason, 'GRANT_EXPIRED');
  assert.equal(prepareAgentOperation({ ...base, grant: { ...base.grant, revokedAt: '2026-12-30T00:00:00.000Z' } }).reason, 'GRANT_REVOKED');
});

test('denies operations and targets outside the server-side grant', () => {
  assert.equal(prepareAgentOperation({ ...base, operation: 'external.send' }).reason, 'GRANT_OPERATION_NOT_ALLOWED');
  assert.equal(prepareAgentOperation({ ...base, target: { ...base.target, id: 'other-repo' } }).reason, 'GRANT_TARGET_NOT_ALLOWED');
});

test('allows a low-risk operation only within the trusted grant and target', () => {
  const result = prepareAgentOperation(base);
  assert.equal(result.decision, 'ALLOW');
  assert.equal(result.reason, 'SCOPED_CAPABILITY_GRANTED');
  assert.equal(result.binding.ownerId, 'owner-1');
  assert.equal(result.binding.targetId, 'repo-main');
});

test('high-impact action is pending until the trusted approval is atomically consumed', () => {
  const approval = {
    id: 'approval-1', status: 'approved', ownerId: 'owner-1', agentId: 'forge-1',
    operation: 'production.deploy', targetId: 'midad-prod', taskId: 'task-002',
    expiresAt: '2027-01-01T00:00:00.000Z', consumedAt: null,
  };
  const prepared = prepareAgentOperation({
    ...base,
    operation: 'production.deploy',
    taskId: 'task-002',
    target: { kind: 'production', id: 'midad-prod', owner: 'midad' },
    environment: { kind: 'production', networkEgress: 'allow', dataClass: 'restricted', persistence: 'durable' },
    approval,
  });
  assert.equal(prepared.decision, 'PENDING_CONSUMPTION');
  assert.equal(prepared.reason, 'ATOMIC_APPROVAL_CONSUMPTION_REQUIRED');
  assert.equal(prepared.binding.approvalId, 'approval-1');
});

test('denies an approval with mismatched owner, agent, operation, target or task', () => {
  const approval = {
    id: 'approval-1', status: 'approved', ownerId: 'owner-1', agentId: 'forge-1',
    operation: 'production.deploy', targetId: 'midad-prod', taskId: 'task-002',
    expiresAt: '2027-01-01T00:00:00.000Z', consumedAt: null,
  };
  const input = {
    ...base, operation: 'production.deploy', taskId: 'task-002',
    target: { kind: 'production', id: 'midad-prod', owner: 'midad' },
    environment: { kind: 'production', networkEgress: 'allow', dataClass: 'restricted', persistence: 'durable' },
    approval,
  };
  for (const patch of [
    { ownerId: 'owner-2' }, { agentId: 'other-agent' }, { operation: 'external.send' },
    { targetId: 'other-target' }, { taskId: 'other-task' }, { consumedAt: '2026-12-30T00:00:00.000Z' },
  ]) {
    assert.equal(prepareAgentOperation({ ...input, approval: { ...approval, ...patch } }).decision, 'DENY');
  }
});

test('finalizes only with a matching trusted atomic-consumption receipt', () => {
  const approval = {
    id: 'approval-1', status: 'approved', ownerId: 'owner-1', agentId: 'forge-1',
    operation: 'production.deploy', targetId: 'midad-prod', taskId: 'task-002',
    expiresAt: '2027-01-01T00:00:00.000Z', consumedAt: null,
  };
  const prepared = prepareAgentOperation({
    ...base, operation: 'production.deploy', taskId: 'task-002',
    target: { kind: 'production', id: 'midad-prod', owner: 'midad' },
    environment: { kind: 'production', networkEgress: 'allow', dataClass: 'restricted', persistence: 'durable' },
    approval,
  });
  const receipt = {
    consumed: true, approvalId: 'approval-1', ownerId: 'owner-1', agentId: 'forge-1',
    operation: 'production.deploy', targetId: 'midad-prod', taskId: 'task-002',
    consumedAt: '2026-12-31T00:01:00.000Z', transactionId: 'tx-001',
  };
  const final = finalizeApprovedOperation(prepared, receipt);
  assert.equal(final.decision, 'ALLOW');
  assert.equal(final.reason, 'APPROVAL_ATOMICALLY_CONSUMED');
});

test('rejects mismatched or non-consumed receipts', () => {
  const approval = {
    id: 'approval-1', status: 'approved', ownerId: 'owner-1', agentId: 'forge-1',
    operation: 'production.deploy', targetId: 'midad-prod', taskId: 'task-002',
    expiresAt: '2027-01-01T00:00:00.000Z', consumedAt: null,
  };
  const prepared = prepareAgentOperation({
    ...base, operation: 'production.deploy', taskId: 'task-002',
    target: { kind: 'production', id: 'midad-prod', owner: 'midad' },
    environment: { kind: 'production', networkEgress: 'allow', dataClass: 'restricted', persistence: 'durable' },
    approval,
  });
  const receipt = {
    consumed: true, approvalId: 'approval-1', ownerId: 'owner-1', agentId: 'forge-1',
    operation: 'production.deploy', targetId: 'midad-prod', taskId: 'task-002',
    consumedAt: '2026-12-31T00:01:00.000Z', transactionId: 'tx-001',
  };
  assert.equal(finalizeApprovedOperation(prepared, { ...receipt, targetId: 'other-target' }).decision, 'DENY');
  assert.equal(finalizeApprovedOperation(prepared, { ...receipt, consumed: false }).decision, 'DENY');
});

test('cannot finalize an operation that did not require approval consumption', () => {
  const prepared = prepareAgentOperation(base);
  assert.equal(finalizeApprovedOperation(prepared, {}).decision, 'DENY');
});
