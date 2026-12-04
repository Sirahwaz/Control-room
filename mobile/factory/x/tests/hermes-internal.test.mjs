import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeHermesInternalRequest,
  summarizeHermesNodes
} from "../continuity-ledger/hermes-internal.mjs";

const owner = "123e4567-e89b-42d3-a456-426614174000";
const nodeId = "123e4567-e89b-42d3-a456-426614174001";
const caps = ["hermes-agent-execution", "hermes-api-loopback"];

test("accepts owner-scoped Hermes node status request only", () => {
  assert.deepEqual(normalizeHermesInternalRequest("/internal/hermes/nodes/status", { owner_id: owner }), { owner_id: owner });
  assert.throws(() => normalizeHermesInternalRequest("/internal/hermes/nodes/status", { owner_id: owner, node_id: nodeId }), /HERMES_NODE_STATUS_OWNER_INVALID/);
});

test("allows enrollment only with explicit consent and exact Hermes capabilities", () => {
  assert.deepEqual(normalizeHermesInternalRequest("/internal/hermes/nodes/enroll", {
    node_id: nodeId, owner_id: owner, consent_confirmed: true, capabilities: caps
  }), { node_id: nodeId, owner_id: owner, consent_confirmed: true, capabilities: caps });
  assert.throws(() => normalizeHermesInternalRequest("/internal/hermes/nodes/enroll", {
    node_id: nodeId, owner_id: owner, consent_confirmed: false, capabilities: caps
  }), /HERMES_NODE_ENROLLMENT_POLICY_REJECTED/);
  assert.throws(() => normalizeHermesInternalRequest("/internal/hermes/nodes/enroll", {
    node_id: nodeId, owner_id: owner, consent_confirmed: true, capabilities: [...caps, "generic-execution"]
  }), /HERMES_NODE_ENROLLMENT_POLICY_REJECTED/);
});

test("returns bounded non-secret status and computes heartbeat eligibility", () => {
  const result = summarizeHermesNodes([{
    node_id: nodeId, owner_id: owner, state: "READY",
    enrolled_capabilities_json: JSON.stringify(caps),
    capabilities_json: JSON.stringify(caps),
    agent_version: "midad-hermes-relay-1",
    heartbeat_at_ms: 1_000_000,
    revoked_at_ms: null,
    token_hash: "must-not-leak"
  }], owner, 1_020_000);
  assert.equal(result.paired, true);
  assert.equal(result.eligible, true);
  assert.equal(result.nodes[0].heartbeat_age_seconds, 20);
  assert.equal(Object.hasOwn(result.nodes[0], "token_hash"), false);
});

test("does not report stale, revoked, or another owner's device as eligible", () => {
  const rows = [
    { node_id: nodeId, owner_id: owner, state: "READY", enrolled_capabilities_json: JSON.stringify(caps), capabilities_json: JSON.stringify(caps), heartbeat_at_ms: 1, revoked_at_ms: null },
    { node_id: nodeId, owner_id: "123e4567-e89b-42d3-a456-426614174002", state: "READY", enrolled_capabilities_json: JSON.stringify(caps), capabilities_json: JSON.stringify(caps), heartbeat_at_ms: 1_000_000, revoked_at_ms: null }
  ];
  const result = summarizeHermesNodes(rows, owner, 1_000_000);
  assert.equal(result.paired, true);
  assert.equal(result.eligible, false);
  assert.equal(result.nodes[0].eligible, false);
  assert.equal(result.nodes.length, 1);
});
