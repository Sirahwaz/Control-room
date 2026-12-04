const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TASK_STATES = new Set(["QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "BLOCKED", "UNKNOWN"]);
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

export function normalizeDeviceHeartbeat(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("invalid_heartbeat");
  const { deviceId, userId, gatewayState, apiState, hermesVersion, sentAt } = input;
  if (!UUID.test(String(deviceId || "")) || !UUID.test(String(userId || ""))) throw new Error("invalid_device_identity");
  if (!["RUNNING", "STOPPED", "UNKNOWN"].includes(gatewayState)) throw new Error("invalid_gateway_state");
  if (!["READY", "DISABLED", "UNAVAILABLE", "UNKNOWN"].includes(apiState)) throw new Error("invalid_api_state");
  if (typeof hermesVersion !== "string" || hermesVersion.length > 80) throw new Error("invalid_hermes_version");
  const timestamp = Date.parse(sentAt);
  if (!Number.isFinite(timestamp)) throw new Error("invalid_sent_at");
  return { deviceId, userId, gatewayState, apiState, hermesVersion, sentAt: new Date(timestamp).toISOString() };
}

export function assertFreshTimestamp(value, nowMs = Date.now(), maxSkewMs = MAX_CLOCK_SKEW_MS) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp) || Math.abs(nowMs - timestamp) > maxSkewMs) throw new Error("stale_or_future_request");
  return true;
}

export function normalizeRelayTask(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("invalid_relay_task");
  const taskId = String(input.taskId || "");
  const deviceId = String(input.deviceId || "");
  const userId = String(input.userId || "");
  const idempotencyKey = String(input.idempotencyKey || "");
  if (!UUID.test(taskId) || !UUID.test(deviceId) || !UUID.test(userId)) throw new Error("invalid_relay_identity");
  if (!/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)) throw new Error("invalid_idempotency_key");
  if (typeof input.task !== "string" || !input.task.trim() || input.task.length > 4000) throw new Error("invalid_task");
  if (input.context !== undefined && input.context !== null &&
      (typeof input.context !== "object" || Array.isArray(input.context) ||
       new TextEncoder().encode(JSON.stringify(input.context)).byteLength > 12000)) {
    throw new Error("invalid_task_context");
  }
  return {
    taskId, deviceId, userId, idempotencyKey,
    task: input.task.trim(),
    context: input.context ?? null,
    createdAt: new Date(input.createdAt || Date.now()).toISOString()
  };
}

export function assertRelayOwnership({ authenticatedUserId, deviceOwnerId, taskOwnerId }) {
  if (![authenticatedUserId, deviceOwnerId, taskOwnerId].every(v => typeof v === "string" && UUID.test(v))) {
    throw new Error("relay_identity_required");
  }
  if (authenticatedUserId !== deviceOwnerId || authenticatedUserId !== taskOwnerId) {
    throw new Error("relay_owner_mismatch");
  }
  return true;
}

export function normalizeRelayResult(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("invalid_task_result");
  const state = String(input.state || "").toUpperCase();
  if (!TASK_STATES.has(state)) throw new Error("invalid_task_state");
  if (typeof input.taskId !== "string" || !UUID.test(input.taskId)) throw new Error("invalid_task_id");
  const result = typeof input.result === "string" ? input.result : JSON.stringify(input.result ?? "");
  return {
    taskId: input.taskId,
    state,
    result: result.slice(0, 8000),
    completedAt: input.completedAt ? new Date(input.completedAt).toISOString() : null
  };
}
