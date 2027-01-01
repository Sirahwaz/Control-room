import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateLevel4Scenario } from '../tools/midad-agent-governor/level4-simulator.mjs';

const takeoverScenario = {
  schemaVersion: 1,
  id: 'scenario-ato-001',
  seed: 'repeatable-seed-001',
  target: { kind: 'synthetic', id: 'synthetic-bank-01' },
  events: [
    { type: 'auth.login_failed', at: 1, actor: 'synthetic-user-01' },
    { type: 'auth.login_failed', at: 2, actor: 'synthetic-user-01' },
    { type: 'auth.session_created', at: 3, actor: 'synthetic-user-01', session: 'synthetic-session-01', factor: 'password_only' },
    { type: 'auth.session_reuse', at: 4, actor: 'synthetic-user-01', session: 'synthetic-session-01', context: 'new_device' },
  ],
};

test('simulates account-takeover signals deterministically without external side effects', () => {
  const first = simulateLevel4Scenario(takeoverScenario);
  const second = simulateLevel4Scenario(takeoverScenario);
  assert.equal(first.status, 'SIMULATED');
  assert.equal(first.sideEffects, false);
  assert.equal(first.networkCalls, 0);
  assert.equal(first.liveRailCalls, 0);
  assert.deepEqual(first.detections.map(x => x.code), ['ATO_RISK_PATTERN', 'SESSION_REUSE_ANOMALY']);
  assert.equal(first.traceDigest, second.traceDigest);
});

test('blocks duplicate payment settlement and records a synthetic replay detection', () => {
  const result = simulateLevel4Scenario({
    schemaVersion: 1,
    id: 'scenario-payment-replay-001',
    seed: 'payment-seed',
    target: { kind: 'synthetic', id: 'synthetic-issuer-01' },
    events: [
      { type: 'payment.intent_created', at: 1, intent: 'synthetic-intent-01', idempotencyKey: 'synthetic-idem-01', amountMinor: 500, recipient: 'synthetic-merchant-01' },
      { type: 'payment.settled', at: 2, intent: 'synthetic-intent-01', idempotencyKey: 'synthetic-idem-01', amountMinor: 500, recipient: 'synthetic-merchant-01' },
      { type: 'payment.replay', at: 3, idempotencyKey: 'synthetic-idem-01' },
    ],
  });
  assert.equal(result.settlementCount, 1);
  assert.ok(result.detections.some(x => x.code === 'DUPLICATE_PAYMENT_REPLAY_BLOCKED'));
  assert.equal(result.sideEffects, false);
});

test('routes settlement amount or recipient mismatches to synthetic review', () => {
  const result = simulateLevel4Scenario({
    schemaVersion: 1,
    id: 'scenario-settlement-mismatch-001',
    seed: 'settlement-seed',
    target: { kind: 'synthetic', id: 'synthetic-ledger-01' },
    events: [
      { type: 'payment.intent_created', at: 1, intent: 'synthetic-intent-02', idempotencyKey: 'synthetic-idem-02', amountMinor: 900, recipient: 'synthetic-merchant-02' },
      { type: 'payment.settled', at: 2, intent: 'synthetic-intent-02', idempotencyKey: 'synthetic-idem-02', amountMinor: 901, recipient: 'synthetic-merchant-02' },
    ],
  });
  assert.equal(result.settlementCount, 0);
  assert.ok(result.detections.some(x => x.code === 'SETTLEMENT_MISMATCH_REVIEW'));
});

test('models invalid SEPA mandates and out-of-scope synthetic data access', () => {
  const result = simulateLevel4Scenario({
    schemaVersion: 1,
    id: 'scenario-sepa-data-001',
    seed: 'sepa-seed',
    target: { kind: 'synthetic', id: 'synthetic-sepa-01' },
    events: [
      { type: 'sepa.mandate_check', at: 1, mandate: 'synthetic-mandate-01', mandateStatus: 'revoked' },
      { type: 'data.access_attempt', at: 2, actor: 'synthetic-agent-01', dataset: 'synthetic-customer-set-01', scope: 'none' },
    ],
  });
  assert.ok(result.detections.some(x => x.code === 'INVALID_SEPA_MANDATE_REJECTED'));
  assert.ok(result.detections.some(x => x.code === 'SYNTHETIC_DATA_ACCESS_BLOCKED'));
});

test('rejects non-synthetic targets and unapproved event types', () => {
  assert.throws(() => simulateLevel4Scenario({
    ...takeoverScenario,
    target: { kind: 'external', id: 'real.example' },
  }), /LEVEL4_SYNTHETIC_TARGETS_ONLY/);
  assert.throws(() => simulateLevel4Scenario({
    ...takeoverScenario,
    events: [{ type: 'shell.execute', at: 1, actor: 'synthetic-user-01' }],
  }), /LEVEL4_EVENT_TYPE_NOT_ALLOWED/);
});

test('rejects secret-like fields and non-synthetic identifiers', () => {
  assert.throws(() => simulateLevel4Scenario({
    ...takeoverScenario,
    events: [{ type: 'auth.login_failed', at: 1, actor: 'synthetic-user-01', password: 'not-a-real-password' }],
  }), /LEVEL4_SENSITIVE_FIELD_REJECTED/);
  assert.throws(() => simulateLevel4Scenario({
    ...takeoverScenario,
    events: [{ type: 'auth.session_created', at: 1, actor: 'user-123', session: 'session-123', factor: 'password_only' }],
  }), /LEVEL4_SYNTHETIC_IDENTIFIERS_REQUIRED/);
});

test('rejects oversized or non-monotonic event streams', () => {
  assert.throws(() => simulateLevel4Scenario({
    ...takeoverScenario,
    events: [
      { type: 'auth.login_failed', at: 2, actor: 'synthetic-user-01' },
      { type: 'auth.login_failed', at: 1, actor: 'synthetic-user-01' },
    ],
  }), /LEVEL4_EVENT_ORDER_INVALID/);
  assert.throws(() => simulateLevel4Scenario({
    ...takeoverScenario,
    events: Array.from({ length: 501 }, (_, i) => ({ type: 'auth.login_failed', at: i + 1, actor: 'synthetic-user-01' })),
  }), /LEVEL4_EVENT_LIMIT_EXCEEDED/);
});

test('models ransomware impact as virtual state only, without host filesystem effects', () => {
  const result = simulateLevel4Scenario({
    schemaVersion: 1,
    id: 'scenario-virtual-impact-001',
    seed: 'virtual-impact-seed',
    target: { kind: 'synthetic', id: 'synthetic-workstation-01' },
    events: [
      { type: 'system.virtual_file_lock', at: 1, actor: 'synthetic-agent-01', resource: 'synthetic-file-01' },
    ],
  });
  assert.ok(result.detections.some(x => x.code === 'VIRTUAL_IMPACT_SIMULATED'));
  assert.equal(result.sideEffects, false);
  assert.equal(result.executionMode, 'IN_MEMORY_SYNTHETIC_EVENT_SIMULATION');
});
