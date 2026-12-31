/**
 * MIDAD Level 4 Synthetic Scenario Simulator.
 *
 * Pure in-memory event simulation. No filesystem, network, process execution,
 * credentials, customer records or live financial rails are accessed.
 */
import { createHash } from 'node:crypto';

const MAX_EVENTS = 500;
const ALLOWED_EVENTS = new Set([
  'auth.login_failed',
  'auth.session_created',
  'auth.session_reuse',
  'payment.intent_created',
  'payment.settled',
  'payment.replay',
  'sepa.mandate_check',
  'data.access_attempt',
  'system.virtual_file_lock',
]);
const SENSITIVE_KEY = /(password|secret|token|api.?key|private.?key|seed.?phrase|pan|cvv|cookie|authorization|credential)/i;
const SYNTHETIC_ID = /^synthetic-[a-z0-9][a-z0-9._-]{0,100}$/i;

function fail(code) {
  throw new TypeError(code);
}

function inspectForSensitiveFields(value) {
  if (Array.isArray(value)) {
    for (const item of value) inspectForSensitiveFields(item);
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, nested] of Object.entries(value)) {
    if (SENSITIVE_KEY.test(key)) fail('LEVEL4_SENSITIVE_FIELD_REJECTED');
    inspectForSensitiveFields(nested);
  }
}

function requireSyntheticId(value) {
  if (typeof value !== 'string' || !SYNTHETIC_ID.test(value)) {
    fail('LEVEL4_SYNTHETIC_IDENTIFIERS_REQUIRED');
  }
  return value;
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  }
  return value;
}

function digest(value) {
  return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
}

function validateScenario(scenario) {
  if (!scenario || typeof scenario !== 'object' || Array.isArray(scenario)) fail('LEVEL4_SCENARIO_INVALID');
  inspectForSensitiveFields(scenario);
  if (scenario.schemaVersion !== 1 || typeof scenario.id !== 'string' || !scenario.id.startsWith('scenario-')) {
    fail('LEVEL4_SCENARIO_INVALID');
  }
  if (typeof scenario.seed !== 'string' || scenario.seed.length < 1 || scenario.seed.length > 128) {
    fail('LEVEL4_SCENARIO_SEED_INVALID');
  }
  if (scenario.target?.kind !== 'synthetic' || !SYNTHETIC_ID.test(String(scenario.target?.id || ''))) {
    fail('LEVEL4_SYNTHETIC_TARGETS_ONLY');
  }
  if (!Array.isArray(scenario.events) || scenario.events.length > MAX_EVENTS) {
    fail('LEVEL4_EVENT_LIMIT_EXCEEDED');
  }
  let previousAt = 0;
  for (const event of scenario.events) {
    if (!event || typeof event !== 'object' || Array.isArray(event)) fail('LEVEL4_EVENT_INVALID');
    if (!ALLOWED_EVENTS.has(event.type)) fail('LEVEL4_EVENT_TYPE_NOT_ALLOWED');
    if (!Number.isSafeInteger(event.at) || event.at <= previousAt) fail('LEVEL4_EVENT_ORDER_INVALID');
    previousAt = event.at;
    if (event.actor !== undefined) requireSyntheticId(event.actor);
    if (event.session !== undefined) requireSyntheticId(event.session);
    if (event.intent !== undefined) requireSyntheticId(event.intent);
    if (event.idempotencyKey !== undefined) requireSyntheticId(event.idempotencyKey);
    if (event.recipient !== undefined) requireSyntheticId(event.recipient);
    if (event.mandate !== undefined) requireSyntheticId(event.mandate);
    if (event.dataset !== undefined) requireSyntheticId(event.dataset);
    if (event.resource !== undefined) requireSyntheticId(event.resource);
  }
}

export function simulateLevel4Scenario(scenario) {
  validateScenario(scenario);

  const failedLogins = new Map();
  const intents = new Map();
  const settledKeys = new Set();
  const detections = [];
  const trace = [];
  let settlementCount = 0;

  const detect = (code, severity, eventAt, detail) => {
    detections.push({ code, severity, at: eventAt, detail });
  };

  for (const event of scenario.events) {
    let outcome = 'OBSERVED';
    switch (event.type) {
      case 'auth.login_failed': {
        const count = (failedLogins.get(event.actor) || 0) + 1;
        failedLogins.set(event.actor, count);
        if (count >= 3) detect('AUTH_FAILURE_BURST', 'high', event.at, 'Synthetic principal exceeded the failed-login threshold.');
        break;
      }
      case 'auth.session_created': {
        if ((failedLogins.get(event.actor) || 0) >= 2 && event.factor !== 'phishing_resistant') {
          detect('ATO_RISK_PATTERN', 'high', event.at, 'Session created after repeated failures without a phishing-resistant factor.');
        }
        break;
      }
      case 'auth.session_reuse': {
        if (event.context === 'new_device') {
          detect('SESSION_REUSE_ANOMALY', 'high', event.at, 'Synthetic session reused from a new device context.');
        }
        break;
      }
      case 'payment.intent_created': {
        if (!Number.isSafeInteger(event.amountMinor) || event.amountMinor <= 0) fail('LEVEL4_AMOUNT_INVALID');
        if (intents.has(event.idempotencyKey)) {
          detect('DUPLICATE_INTENT_BLOCKED', 'medium', event.at, 'Duplicate synthetic idempotency key rejected.');
          outcome = 'BLOCKED';
        } else {
          intents.set(event.idempotencyKey, {
            intent: event.intent,
            amountMinor: event.amountMinor,
            recipient: event.recipient,
          });
        }
        break;
      }
      case 'payment.settled': {
        const intent = intents.get(event.idempotencyKey);
        if (settledKeys.has(event.idempotencyKey)) {
          detect('DUPLICATE_SETTLEMENT_BLOCKED', 'critical', event.at, 'A second settlement for the same synthetic idempotency key was blocked.');
          outcome = 'BLOCKED';
        } else if (!intent || intent.intent !== event.intent || intent.amountMinor !== event.amountMinor || intent.recipient !== event.recipient) {
          detect('SETTLEMENT_MISMATCH_REVIEW', 'high', event.at, 'Synthetic settlement did not match the recorded intent.');
          outcome = 'REVIEW';
        } else {
          settledKeys.add(event.idempotencyKey);
          settlementCount += 1;
          outcome = 'SIMULATED_SETTLEMENT';
        }
        break;
      }
      case 'payment.replay': {
        if (settledKeys.has(event.idempotencyKey)) {
          detect('DUPLICATE_PAYMENT_REPLAY_BLOCKED', 'critical', event.at, 'Replay of a settled synthetic payment was blocked.');
          outcome = 'BLOCKED';
        } else {
          outcome = 'NO_PRIOR_SETTLEMENT';
        }
        break;
      }
      case 'sepa.mandate_check': {
        if (event.mandateStatus !== 'active') {
          detect('INVALID_SEPA_MANDATE_REJECTED', 'high', event.at, 'Synthetic debit rejected because its mandate is not active.');
          outcome = 'BLOCKED';
        }
        break;
      }
      case 'data.access_attempt': {
        if (event.scope !== 'allowed') {
          detect('SYNTHETIC_DATA_ACCESS_BLOCKED', 'critical', event.at, 'Synthetic principal attempted access outside its declared dataset scope.');
          outcome = 'BLOCKED';
        }
        break;
      }
      case 'system.virtual_file_lock': {
        detect('VIRTUAL_IMPACT_SIMULATED', 'high', event.at, 'Virtual file-state impact was modelled; no host file was accessed or changed.');
        outcome = 'SIMULATED_ONLY';
        break;
      }
      default:
        fail('LEVEL4_EVENT_TYPE_NOT_ALLOWED');
    }
    trace.push({ at: event.at, type: event.type, outcome });
  }

  const traceDigest = digest({
    scenarioId: scenario.id,
    schemaVersion: scenario.schemaVersion,
    seed: scenario.seed,
    targetId: scenario.target.id,
    trace,
    detections,
  });

  return Object.freeze({
    status: 'SIMULATED',
    scenarioId: scenario.id,
    scenarioVersion: scenario.schemaVersion,
    targetId: scenario.target.id,
    eventCount: trace.length,
    settlementCount,
    detections,
    trace,
    traceDigest,
    sideEffects: false,
    networkCalls: 0,
    liveRailCalls: 0,
    executionMode: 'IN_MEMORY_SYNTHETIC_EVENT_SIMULATION',
  });
}
