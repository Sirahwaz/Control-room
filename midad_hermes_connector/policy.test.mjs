import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeHermesTask,
  assertDeviceOwnership,
  redactHermesOutput,
  normalizeTaskState
} from "./policy.mjs";

test("accepts a bounded natural-language task and normalizes whitespace", () => {
  assert.deepEqual(normalizeHermesTask({ task: "  inspect gateway status  " }), {
    task: "inspect gateway status",
    context: null
  });
});

test("rejects empty and oversized tasks", () => {
  assert.throws(() => normalizeHermesTask({ task: "  " }), /task_required/);
  assert.throws(() => normalizeHermesTask({ task: "x".repeat(4001) }), /task_too_long/);
});

test("accepts only plain object context within the byte limit", () => {
  assert.deepEqual(normalizeHermesTask({ task: "check status", context: { scope: "read-only" } }).context, {
    scope: "read-only"
  });
  assert.throws(() => normalizeHermesTask({ task: "check status", context: "not-an-object" }), /context_must_be_object/);
  assert.throws(() => normalizeHermesTask({ task: "check status", context: { data: "x".repeat(12001) } }), /context_too_large/);
});

test("enforces device ownership using authenticated identity", () => {
  assert.equal(assertDeviceOwnership({ authenticatedUserId: "user-a", deviceOwnerId: "user-a" }), true);
  assert.throws(() => assertDeviceOwnership({ authenticatedUserId: "user-a", deviceOwnerId: "user-b" }), /device_owner_mismatch/);
  assert.throws(() => assertDeviceOwnership({ authenticatedUserId: "", deviceOwnerId: "user-a" }), /identity_required/);
});

test("redacts bearer tokens and common API key patterns", () => {
  const result = redactHermesOutput("Authorization: Bearer abcdefghijklmnopqrstuvwxyz0123456789 sk-or-123456789012345678901234");
  assert.doesNotMatch(result, /abcdefghijklmnopqrstuvwxyz0123456789/);
  assert.doesNotMatch(result, /sk-or-123456789012345678901234/);
  assert.match(result, /[REDACTED]/);
});

test("redacts values under sensitive JSON keys", () => {
  const result = redactHermesOutput('{"api_key":"secret-value","status":"ok"}');
  assert.doesNotMatch(result, /secret-value/);
  assert.match(result, /"status":"ok"/);
});

test("truncates output after redaction", () => {
  const result = redactHermesOutput("a".repeat(100), { maxChars: 20 });
  assert.equal(result.length, 20);
});

test("accepts only documented task states", () => {
  for (const state of ["QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "BLOCKED", "UNKNOWN"]) {
    assert.equal(normalizeTaskState(state), state);
  }
  assert.throws(() => normalizeTaskState("DONE"), /invalid_task_state/);
});
