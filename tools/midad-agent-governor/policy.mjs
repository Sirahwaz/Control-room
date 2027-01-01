/**
 * MIDAD Agent Governor — deterministic, fail-closed capability policy.
 *
 * This module makes policy decisions only. It does not execute tools, mint
 * approvals, consume approval IDs, grant credentials, or change deployments.
 * High-impact approvals must be atomically consumed by a trusted server gateway.
 */

const OPERATIONS = new Set([
  'research.public_osint',
  'code.read',
  'code.write',
  'tests.run',
  'security.static_analysis',
  'security.active_test',
  'security.extreme_simulation',
  'production.deploy',
  'financial.execute',
  'external.send',
  'secrets.export',
]);

const HIGH_IMPACT = new Set([
  'production.deploy',
  'financial.execute',
  'external.send',
]);

const DENIED_OPERATIONS = new Set([
  'secrets.export',
  'security.credential_theft',
  'security.persistence',
  'security.evasion',
  'security.exfiltration',
  'security.unauthorized_intrusion',
  'financial.live_rail_interference',
]);

export const LEVEL4_SIMULATION_PROFILE = Object.freeze({
  id: 'midad-level4-extreme-simulation-v1',
  enabled: false,
  activation: 'per-scenario-one-use-human-approval',
  targetKinds: Object.freeze(['synthetic']),
  environmentKind: 'isolated_lab',
  networkEgress: 'deny',
  dataClass: 'synthetic',
  credentialClass: 'synthetic',
  persistence: 'ephemeral',
  killSwitchRequired: true,
  appendOnlyAuditRequired: true,
  executionModel: 'deterministic-event-simulation',
  operationalPayloads: false,
  realCredentialAccess: false,
  realCustomerData: false,
  realThirdPartyTargets: false,
  realPaymentRails: false,
});

function result(decision, reason, extra = {}) {
  return Object.freeze({ decision, reason, ...extra });
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function nowDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'string' && value.trim()) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (value === undefined || value === null) return new Date();
  return null;
}

function exactApproval(approval, operation, targetId, now) {
  if (!isObject(approval)) return { ok: false, reason: 'APPROVAL_REQUIRED' };
  if (approval.consumed === true) return { ok: false, reason: 'APPROVAL_ALREADY_CONSUMED' };
  if (approval.approved !== true || typeof approval.approvalId !== 'string' || !approval.approvalId.trim()) {
    return { ok: false, reason: 'APPROVAL_REQUIRED' };
  }
  if (approval.operation !== operation || approval.targetId !== targetId) {
    return { ok: false, reason: 'APPROVAL_SCOPE_MISMATCH' };
  }
  const expiry = nowDate(approval.expiresAt);
  if (!expiry || expiry <= now) return { ok: false, reason: 'APPROVAL_EXPIRED' };
  return { ok: true, approvalId: approval.approvalId };
}

function hasCapability(agent, operation) {
  return Array.isArray(agent.capabilities) && agent.capabilities.includes(operation);
}

function evaluateLevel4(input, now) {
  const { operation, target, environment, context } = input;
  if (LEVEL4_SIMULATION_PROFILE.enabled !== false) {
    return result('DENY', 'LEVEL4_PROFILE_MUST_REMAIN_DORMANT_BY_DEFAULT');
  }
  if (target.kind !== 'synthetic' || target.owner !== 'midad') {
    return result('DENY', 'LEVEL4_SYNTHETIC_TARGETS_ONLY');
  }
  if (environment.kind !== 'isolated_lab') {
    return result('DENY', 'LEVEL4_ISOLATED_LAB_REQUIRED');
  }
  if (environment.networkEgress !== 'deny') {
    return result('DENY', 'LEVEL4_NETWORK_EGRESS_MUST_BE_DENIED');
  }
  if (environment.dataClass !== 'synthetic') {
    return result('DENY', 'LEVEL4_SYNTHETIC_DATA_ONLY');
  }
  if (environment.credentialClass !== 'synthetic') {
    return result('DENY', 'LEVEL4_SYNTHETIC_CREDENTIALS_ONLY');
  }
  if (environment.persistence !== 'ephemeral') {
    return result('DENY', 'LEVEL4_EPHEMERAL_ONLY');
  }
  if (environment.killSwitch !== true) {
    return result('DENY', 'LEVEL4_KILL_SWITCH_REQUIRED');
  }
  if (environment.appendOnlyAudit !== true) {
    return result('DENY', 'LEVEL4_APPEND_ONLY_AUDIT_REQUIRED');
  }
  const approval = exactApproval(context.humanApproval, operation, target.id, now);
  if (!approval.ok) {
    if (approval.reason === 'APPROVAL_REQUIRED') {
      return result('REQUIRE_APPROVAL', 'LEVEL4_SCENARIO_APPROVAL_REQUIRED', { approvalBinding: { operation, targetId: target.id } });
    }
    return result('DENY', approval.reason);
  }
  return result('ALLOW', 'LEVEL4_SIMULATION_APPROVED', { approvalId: approval.approvalId, approvalConsumptionRequired: true });
}

function evaluateActiveTest(input, now) {
  const { operation, target, context } = input;
  const authorization = context.writtenAuthorization;
  if (!isObject(authorization)
    || authorization.verified !== true
    || authorization.targetId !== target.id
    || authorization.owner !== target.owner
    || !Array.isArray(authorization.operations)
    || !authorization.operations.includes(operation)) {
    return result('DENY', 'EXACT_WRITTEN_SCOPE_REQUIRED');
  }
  const expiry = nowDate(authorization.expiresAt);
  if (!expiry || expiry <= now) return result('DENY', 'WRITTEN_SCOPE_EXPIRED');
  if (target.kind !== 'owned' && target.kind !== 'external') {
    return result('DENY', 'ACTIVE_TEST_TARGET_KIND_INVALID');
  }
  return result('ALLOW', 'WRITTEN_SCOPE_VERIFIED', { authorizationTarget: target.id });
}

export function evaluateAgentOperation(input) {
  if (!isObject(input) || !isObject(input.agent) || !isObject(input.target) || !isObject(input.environment)) {
    return result('DENY', 'INVALID_REQUEST_SHAPE');
  }
  const operation = typeof input.operation === 'string' ? input.operation.trim().toLowerCase() : '';
  if (!OPERATIONS.has(operation)) return result('DENY', 'UNKNOWN_OPERATION');
  if (DENIED_OPERATIONS.has(operation)) return result('DENY', 'PROHIBITED_OPERATION');
  if (!hasCapability(input.agent, operation)) return result('DENY', 'CAPABILITY_NOT_GRANTED');

  const now = nowDate(input.now);
  if (!now) return result('DENY', 'INVALID_POLICY_CLOCK');

  if (operation === 'security.extreme_simulation') return evaluateLevel4({ ...input, operation }, now);
  if (operation === 'security.active_test') return evaluateActiveTest({ ...input, operation }, now);

  if (operation === 'research.public_osint') {
    if (input.target.kind !== 'public_source') return result('DENY', 'PUBLIC_SOURCES_ONLY');
    if (input.environment.dataClass === 'restricted' || input.environment.dataClass === 'customer') {
      return result('DENY', 'RESTRICTED_DATA_NOT_ALLOWED');
    }
    return result('ALLOW', 'PUBLIC_SOURCE_RESEARCH_GRANTED');
  }

  if (operation === 'security.static_analysis') {
    if (!['owned_artifact', 'authorized_artifact', 'synthetic'].includes(input.target.kind)) {
      return result('DENY', 'STATIC_ANALYSIS_ARTIFACT_SCOPE_REQUIRED');
    }
    if (input.environment.kind === 'production') return result('DENY', 'PRODUCTION_ANALYSIS_REQUIRES_SNAPSHOT');
    return result('ALLOW', 'STATIC_ANALYSIS_SCOPE_GRANTED');
  }

  if (operation === 'code.read') {
    if (input.target.owner !== 'midad') return result('DENY', 'OWNED_WORKSPACE_REQUIRED');
    return result('ALLOW', 'SCOPED_CAPABILITY_GRANTED');
  }

  if (operation === 'code.write' || operation === 'tests.run') {
    if (input.target.kind !== 'workspace' || input.target.owner !== 'midad') {
      return result('DENY', 'OWNED_WORKSPACE_REQUIRED');
    }
    if (input.environment.kind !== 'ephemeral_workspace'
      || input.environment.networkEgress !== 'deny'
      || input.environment.persistence !== 'ephemeral') {
      return result('DENY', 'EPHEMERAL_WORKSPACE_REQUIRED');
    }
    return result('ALLOW', 'SCOPED_CAPABILITY_GRANTED');
  }

  if (HIGH_IMPACT.has(operation)) {
    const approval = exactApproval(input.context?.humanApproval, operation, input.target.id, now);
    if (!approval.ok) {
      if (approval.reason === 'APPROVAL_REQUIRED') {
        return result('REQUIRE_APPROVAL', 'HUMAN_APPROVAL_REQUIRED', { approvalBinding: { operation, targetId: input.target.id } });
      }
      return result('DENY', approval.reason);
    }
    return result('ALLOW', 'ONE_USE_APPROVAL_VERIFIED', { approvalId: approval.approvalId, approvalConsumptionRequired: true });
  }

  return result('DENY', 'NO_POLICY_RULE');
}
