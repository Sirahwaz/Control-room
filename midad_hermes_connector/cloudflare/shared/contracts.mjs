const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SENSITIVE_KEY = /(?:api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password|private[_-]?key|authorization|cookie|mnemonic|seed|credential)/i;
const SENSITIVE_VALUE = /(?:\bBearer\s+[A-Za-z0-9._~+\/-]{16,}|\bsk-(?:or-)?[A-Za-z0-9_-]{20,}|\bgh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/i;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasSensitive(value, depth = 0) {
  if (depth > 12) return true;
  if (typeof value === "string") return SENSITIVE_VALUE.test(value);
  if (Array.isArray(value)) return value.some(item => hasSensitive(item, depth + 1));
  if (!isRecord(value)) return false;
  return Object.entries(value).some(([key, child]) =>
    SENSITIVE_KEY.test(key) || hasSensitive(child, depth + 1)
  );
}

export function assertVerifiedOwner({ authUserId, propsUserId } = {}) {
  if (typeof authUserId !== "string" || !UUID.test(authUserId)) {
    throw new Error("verified_subject_required");
  }
  if (typeof propsUserId !== "string" || !UUID.test(propsUserId) || propsUserId !== authUserId) {
    throw new Error("owner_binding_mismatch");
  }
  return authUserId;
}

export function createHermesTaskEnvelope(input = {}) {
  if (Object.hasOwn(input, "ownerId") || Object.hasOwn(input, "owner_id")) {
    throw new Error("caller_owner_forbidden");
  }
  const ownerId = assertVerifiedOwner({
    authUserId: input.authUserId,
    propsUserId: input.propsUserId
  });
  const task = typeof input.task === "string" ? input.task.trim() : "";
  if (!task) throw new Error("task_required");
  if (task.length > 4000) throw new Error("task_too_long");
  const taskId = typeof input.taskId === "string" && UUID.test(input.taskId)
    ? input.taskId : crypto.randomUUID();
  const idempotencyKey = typeof input.idempotencyKey === "string" &&
    /^[A-Za-z0-9._:-]{16,128}$/.test(input.idempotencyKey)
    ? input.idempotencyKey : `midad:hermes:${crypto.randomUUID()}`;
  const context = input.context ?? null;
  if (context !== null && (!isRecord(context) || new TextEncoder().encode(JSON.stringify(context)).byteLength > 8000)) {
    throw new Error("context_invalid_or_too_large");
  }
  if (context !== null && hasSensitive(context)) throw new Error("sensitive_context_rejected");
  return {
    task_id: taskId,
    owner_id: ownerId,
    idempotency_key: idempotencyKey,
    payload: { task, ...(context === null ? {} : { context }) }
  };
}

export function createHermesTaskStatusQuery({ authUserId, propsUserId, taskId } = {}) {
  const ownerId = assertVerifiedOwner({ authUserId, propsUserId });
  if (typeof taskId !== "string" || !UUID.test(taskId)) throw new Error("task_id_invalid");
  return { task_id: taskId, owner_id: ownerId };
}

export function requireScopes(actualScopes, requiredScopes) {
  const actual = new Set(Array.isArray(actualScopes) ? actualScopes : []);
  const required = [...new Set(requiredScopes)];
  const missing = required.filter(scope => !actual.has(scope));
  return { allowed: missing.length === 0, missing };
}

export function parseMcpRequest(value) {
  if (!isRecord(value) || value.jsonrpc !== "2.0" ||
      typeof value.method !== "string" || !value.method || value.method.length > 128) {
    return { valid: false, error: "invalid_request" };
  }
  const hasId = Object.hasOwn(value, "id");
  const id = value.id;
  if (hasId && !(typeof id === "string" || (typeof id === "number" && Number.isFinite(id)))) {
    return { valid: false, error: "invalid_request" };
  }
  if (value.params !== undefined && !isRecord(value.params)) {
    return { valid: false, error: "invalid_params" };
  }
  return {
    valid: true,
    id: hasId ? id : null,
    method: value.method,
    params: value.params ?? {},
    notification: !hasId
  };
}
