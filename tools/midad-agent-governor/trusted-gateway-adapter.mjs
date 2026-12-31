/**
 * MIDAD trusted gateway adapter contract.
 *
 * Inputs must be resolved by a trusted server-side gateway: authenticated
 * principal, registry-backed agent, active capability grant, target metadata,
 * environment metadata and (when present) an approval row read from the
 * authoritative store. Never pass values from a page, model response or task
 * payload as trusted identity/grant/approval data.
 *
 * This module prepares and validates authorization. It does not execute tools
 * or consume approvals. High-impact actions remain PENDING_CONSUMPTION until
 * finalizeApprovedOperation receives a verified receipt from an atomic,
 * server-side one-use consume operation.
 */
import { evaluateAgentOperation } from './policy.mjs';

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function deny(reason, extra = {}) {
  return Object.freeze({ decision: 'DENY', reason, ...extra });
}

function validTime(value, now) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const expiry = Date.parse(value);
  return Number.isFinite(expiry) && expiry > now;
}

function exactApprovalBinding(approval, expected, now) {
  if (!isObject(approval)) return { ok: false, reason: 'APPROVAL_REQUIRED' };
  if (approval.status !== 'approved') return { ok: false, reason: 'APPROVAL_NOT_APPROVED' };
  if (approval.consumedAt !== null && approval.consumedAt !== undefined) {
    return { ok: false, reason: 'APPROVAL_ALREADY_CONSUMED' };
  }
  for (const key of ['ownerId', 'agentId', 'operation', 'targetId', 'taskId']) {
    if (String(approval[key] ?? '') !== String(expected[key] ?? '')) {
      return { ok: false, reason: 'APPROVAL_SCOPE_MISMATCH' };
    }
  }
  if (!validTime(approval.expiresAt, now)) return { ok: false, reason: 'APPROVAL_EXPIRED' };
  if (typeof approval.id !== 'string' || !approval.id.trim()) {
    return { ok: false, reason: 'APPROVAL_ID_REQUIRED' };
  }
  return { ok: true, approvalId: approval.id };
}

export function prepareAgentOperation(input) {
  if (!isObject(input) || !isObject(input.agent) || !isObject(input.grant)
    || !isObject(input.target) || !isObject(input.environment)) {
    return deny('TRUSTED_CONTEXT_REQUIRED');
  }

  const operation = typeof input.operation === 'string' ? input.operation.trim().toLowerCase() : '';
  const taskId = typeof input.taskId === 'string' ? input.taskId.trim() : '';
  const { agent, grant, target, environment } = input;
  if (!operation || !taskId || !agent.id || !agent.ownerId || !grant.id
    || !target.id || !target.kind || !target.owner) {
    return deny('TRUSTED_CONTEXT_INCOMPLETE');
  }

  const nowValue = input.now === undefined ? Date.now() : Date.parse(input.now);
  if (!Number.isFinite(nowValue)) return deny('INVALID_POLICY_CLOCK');

  if (String(agent.ownerId) !== String(grant.ownerId)
    || String(agent.id) !== String(grant.agentId)) {
    return deny('GRANT_IDENTITY_MISMATCH');
  }
  if (grant.status !== 'active') return deny('GRANT_NOT_ACTIVE');
  if (grant.revokedAt !== null && grant.revokedAt !== undefined) return deny('GRANT_REVOKED');
  if (!validTime(grant.expiresAt, nowValue)) return deny('GRANT_EXPIRED');
  if (!Array.isArray(agent.capabilities) || !agent.capabilities.includes(operation)
    || !Array.isArray(grant.capabilities) || !grant.capabilities.includes(operation)) {
    return deny('GRANT_OPERATION_NOT_ALLOWED');
  }
  if (!Array.isArray(grant.targetIds) || !grant.targetIds.includes(String(target.id))) {
    return deny('GRANT_TARGET_NOT_ALLOWED');
  }

  const expected = {
    ownerId: String(agent.ownerId),
    agentId: String(agent.id),
    operation,
    targetId: String(target.id),
    taskId,
  };

  let trustedApproval = null;
  if (input.approval !== undefined && input.approval !== null) {
    const checked = exactApprovalBinding(input.approval, expected, nowValue);
    if (!checked.ok) return deny(checked.reason, { binding: expected });
    trustedApproval = {
      approved: true,
      approvalId: checked.approvalId,
      operation,
      targetId: String(target.id),
      expiresAt: input.approval.expiresAt,
      consumed: false,
    };
  }

  const policy = evaluateAgentOperation({
    agent: { id: String(agent.id), capabilities: [operation] },
    operation,
    target,
    environment,
    context: {
      humanApproval: trustedApproval,
      writtenAuthorization: isObject(input.writtenAuthorization) ? input.writtenAuthorization : null,
    },
    now: new Date(nowValue).toISOString(),
  });

  const binding = Object.freeze({
    ...expected,
    grantId: String(grant.id),
    approvalId: trustedApproval?.approvalId || null,
  });

  if (policy.decision === 'ALLOW' && policy.approvalConsumptionRequired === true) {
    return Object.freeze({
      decision: 'PENDING_CONSUMPTION',
      reason: 'ATOMIC_APPROVAL_CONSUMPTION_REQUIRED',
      binding,
      policyReason: policy.reason,
    });
  }
  return Object.freeze({ ...policy, binding });
}

export function finalizeApprovedOperation(prepared, receipt) {
  if (!isObject(prepared) || prepared.decision !== 'PENDING_CONSUMPTION'
    || !isObject(prepared.binding) || !isObject(receipt)) {
    return deny('APPROVAL_CONSUMPTION_NOT_PENDING');
  }
  const binding = prepared.binding;
  if (receipt.consumed !== true) return deny('APPROVAL_NOT_ATOMICALLY_CONSUMED');
  for (const key of ['approvalId', 'ownerId', 'agentId', 'operation', 'targetId', 'taskId']) {
    if (String(receipt[key] ?? '') !== String(binding[key] ?? '')) {
      return deny('APPROVAL_CONSUMPTION_SCOPE_MISMATCH');
    }
  }
  if (typeof receipt.consumedAt !== 'string' || !Number.isFinite(Date.parse(receipt.consumedAt))) {
    return deny('APPROVAL_CONSUMPTION_TIMESTAMP_REQUIRED');
  }
  if (typeof receipt.transactionId !== 'string' || !receipt.transactionId.trim()) {
    return deny('APPROVAL_CONSUMPTION_RECEIPT_REQUIRED');
  }
  return Object.freeze({
    decision: 'ALLOW',
    reason: 'APPROVAL_ATOMICALLY_CONSUMED',
    binding,
    receiptId: receipt.transactionId,
  });
}
