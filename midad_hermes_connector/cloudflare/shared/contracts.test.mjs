import test from "node:test";
import assert from "node:assert/strict";
import {
  assertVerifiedOwner,
  createHermesTaskEnvelope,
  createHermesTaskStatusQuery,
  requireScopes,
  parseMcpRequest
} from "./contracts.mjs";

const owner = "123e4567-e89b-42d3-a456-426614174000";
const taskId = "123e4567-e89b-42d3-a456-426614174001";

test("binds the owner only from verified OAuth subject and encrypted grant props", () => {
  assert.equal(assertVerifiedOwner({ authUserId: owner, propsUserId: owner }), owner);
  assert.throws(() => assertVerifiedOwner({ authUserId: owner, propsUserId: "123e4567-e89b-42d3-a456-426614174002" }), /owner_binding_mismatch/);
  assert.throws(() => assertVerifiedOwner({ authUserId: "caller-controlled", propsUserId: owner }), /verified_subject_required/);
});

test("builds a bounded Hermes task envelope from verified identity only", () => {
  const result = createHermesTaskEnvelope({
    authUserId: owner,
    propsUserId: owner,
    task: "  inspect Hermes status  ",
    context: { mode: "read-only" },
    taskId,
    idempotencyKey: "midad:hermes:1234567890"
  });
  assert.deepEqual(result, {
    task_id: taskId,
    owner_id: owner,
    idempotency_key: "midad:hermes:1234567890",
    payload: { task: "inspect Hermes status", context: { mode: "read-only" } }
  });
});

test("rejects caller-provided owner identities and credential-bearing context", () => {
  assert.throws(() => createHermesTaskEnvelope({
    authUserId: owner, propsUserId: owner, ownerId: "attacker",
    task: "run", taskId, idempotencyKey: "midad:hermes:1234567890"
  }), /caller_owner_forbidden/);
  assert.throws(() => createHermesTaskEnvelope({
    authUserId: owner, propsUserId: owner, task: "run", taskId,
    idempotencyKey: "midad:hermes:1234567890",
    context: { api_key: "never-send-this" }
  }), /sensitive_context_rejected/);
  assert.throws(() => createHermesTaskEnvelope({
    authUserId: owner, propsUserId: owner, task: "x".repeat(4001), taskId,
    idempotencyKey: "midad:hermes:1234567890"
  }), /task_too_long/);
});

test("builds owner-scoped task status query from verified identity", () => {
  assert.deepEqual(createHermesTaskStatusQuery({ authUserId: owner, propsUserId: owner, taskId }), {
    task_id: taskId, owner_id: owner
  });
  assert.throws(() => createHermesTaskStatusQuery({ authUserId: owner, propsUserId: owner, taskId: "bad" }), /task_id_invalid/);
});

test("enforces scopes without treating a missing scope as read access", () => {
  assert.deepEqual(requireScopes(["mcp:read", "mcp:task:write"], ["mcp:read"]), { allowed: true, missing: [] });
  assert.deepEqual(requireScopes(["mcp:read"], ["mcp:task:write"]), { allowed: false, missing: ["mcp:task:write"] });
  assert.deepEqual(requireScopes(undefined, ["mcp:read"]), { allowed: false, missing: ["mcp:read"] });
});

test("parses valid MCP JSON-RPC request and marks notifications", () => {
  assert.deepEqual(parseMcpRequest({ jsonrpc: "2.0", id: 7, method: "tools/list" }), {
    valid: true, id: 7, method: "tools/list", params: {}, notification: false
  });
  assert.equal(parseMcpRequest({ jsonrpc: "2.0", method: "notifications/initialized" }).notification, true);
  assert.equal(parseMcpRequest({ jsonrpc: "1.0", id: 1, method: "tools/list" }).valid, false);
});
