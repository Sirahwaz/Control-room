import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeDeviceHeartbeat,
  assertFreshTimestamp,
  normalizeRelayTask,
  assertRelayOwnership,
  normalizeRelayResult
} from "./relay-protocol.mjs";

const userId = "123e4567-e89b-42d3-a456-426614174000";
const deviceId = "123e4567-e89b-42d3-a456-426614174001";
const taskId = "123e4567-e89b-42d3-a456-426614174002";

test("normalizes a valid Hermes heartbeat without secrets", () => {
  const value = normalizeDeviceHeartbeat({
    userId, deviceId, gatewayState: "RUNNING", apiState: "READY",
    hermesVersion: "vgit.59a3866", sentAt: "2026-12-04T10:00:00.000Z"
  });
  assert.equal(value.apiState, "READY");
  assert.equal(value.hermesVersion, "vgit.59a3866");
  assert.equal(Object.hasOwn(value, "apiKey"), false);
});

test("rejects malformed heartbeat identity and unsupported states", () => {
  assert.throws(() => normalizeDeviceHeartbeat({ userId: "x", deviceId }), /invalid_device_identity/);
  assert.throws(() => normalizeDeviceHeartbeat({
    userId, deviceId, gatewayState: "RUNNING", apiState: "READY",
    hermesVersion: "x", sentAt: "2026-12-04T10:00:00Z", apiKey: "must-not-be-accepted"
  }), /invalid_api_state/);
});

test("rejects stale or future relay requests", () => {
  assert.equal(assertFreshTimestamp("2026-12-04T10:00:00.000Z", Date.parse("2026-12-04T10:01:00.000Z")), true);
  assert.throws(() => assertFreshTimestamp("2026-12-04T09:00:00.000Z", Date.parse("2026-12-04T10:00:00.000Z")), /stale_or_future_request/);
});

test("normalizes bounded relay task and idempotency key", () => {
  const task = normalizeRelayTask({
    taskId, deviceId, userId, idempotencyKey: "midad-task:1234567890",
    task: "  inspect Hermes status  ", context: { readOnly: true },
    createdAt: "2026-12-04T10:00:00.000Z"
  });
  assert.equal(task.task, "inspect Hermes status");
  assert.deepEqual(task.context, { readOnly: true });
});

test("rejects missing idempotency key, oversized task and non-object context", () => {
  assert.throws(() => normalizeRelayTask({ taskId, deviceId, userId, task: "run" }), /invalid_idempotency_key/);
  assert.throws(() => normalizeRelayTask({ taskId, deviceId, userId, idempotencyKey: "midad-task:1234567890", task: "x".repeat(4001) }), /invalid_task/);
  assert.throws(() => normalizeRelayTask({ taskId, deviceId, userId, idempotencyKey: "midad-task:1234567890", task: "run", context: "bad" }), /invalid_task_context/);
});

test("rejects cross-user and mismatched device ownership", () => {
  assert.equal(assertRelayOwnership({ authenticatedUserId: userId, deviceOwnerId: userId, taskOwnerId: userId }), true);
  assert.throws(() => assertRelayOwnership({ authenticatedUserId: userId, deviceOwnerId: deviceId, taskOwnerId: userId }), /relay_owner_mismatch/);
});

test("accepts bounded task result and rejects invalid state", () => {
  const result = normalizeRelayResult({ taskId, state: "SUCCEEDED", result: "Gateway running" });
  assert.equal(result.state, "SUCCEEDED");
  assert.throws(() => normalizeRelayResult({ taskId, state: "DONE", result: "x" }), /invalid_task_state/);
});
