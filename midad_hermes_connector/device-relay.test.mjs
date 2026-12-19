import test from "node:test";
import assert from "node:assert/strict";
import { validateRelayConfig, buildHeartbeat, extractHermesReply, resolveRelayApproval, buildApprovedTaskClaim } from "./device/relay.mjs";

const valid = {
  MIDAD_CONTINUITY_URL: "https://midad-continuity.example.workers.dev",
  MIDAD_NODE_ID: "123e4567-e89b-42d3-a456-426614174001",
  MIDAD_NODE_TOKEN: "n".repeat(48),
  HERMES_API_URL: "http://127.0.0.1:8642",
  HERMES_API_KEY: "h".repeat(48),
};

test("accepts HTTPS ledger and loopback-only Hermes API configuration", () => {
  assert.deepEqual(validateRelayConfig(valid), {
    continuityUrl: "https://midad-continuity.example.workers.dev",
    nodeId: valid.MIDAD_NODE_ID,
    nodeToken: valid.MIDAD_NODE_TOKEN,
    hermesApiUrl: "http://127.0.0.1:8642",
    hermesApiKey: valid.HERMES_API_KEY,
  });
});

test("rejects public or non-HTTPS relay endpoints and non-loopback Hermes endpoints", () => {
  assert.throws(() => validateRelayConfig({ ...valid, MIDAD_CONTINUITY_URL: "http://example.com" }), /continuity_url_must_be_https/);
  assert.throws(() => validateRelayConfig({ ...valid, HERMES_API_URL: "http://0.0.0.0:8642" }), /hermes_api_must_be_loopback/);
  assert.throws(() => validateRelayConfig({ ...valid, HERMES_API_KEY: "" }), /hermes_api_key_required/);
});

test("heartbeat advertises only the two Hermes capabilities and zero cost", () => {
  const heartbeat = buildHeartbeat({ cpuCount: 8, memoryMb: 4096 });
  assert.deepEqual(heartbeat.capabilities, ["hermes-agent-execution", "hermes-api-loopback"]);
  assert.equal(heartbeat.cost_per_hour_usd, 0);
  assert.equal(heartbeat.cost_estimate_verified, true);
  assert.equal(heartbeat.available_slots, 1);
});

test("extracts only a completed assistant response and rejects interrupted runs", () => {
  assert.equal(extractHermesReply({
    choices: [{ message: { content: "done" }, finish_reason: "stop" }]
  }), "done");
  assert.throws(() => extractHermesReply({
    choices: [{ message: { content: "partial" }, finish_reason: "error" }]
  }), /hermes_execution_not_successful/);
});


test("relay defaults to heartbeat-only and never authorizes a broad queue claim", () => {
  assert.equal(resolveRelayApproval({}), null);
  assert.equal(buildApprovedTaskClaim(null), null);
});

test("relay approval is bound to one exact valid task ID", () => {
  const taskId = "123e4567-e89b-42d3-a456-426614174099";
  assert.equal(resolveRelayApproval({ MIDAD_RELAY_APPROVED_TASK_ID: taskId }), taskId);
  assert.deepEqual(buildApprovedTaskClaim(taskId), {
    task_id: taskId,
    workload: "HERMES_TASK",
    lease_ttl_seconds: 90,
  });
});

test("relay rejects malformed task approval instead of falling back to queue polling", () => {
  assert.throws(
    () => resolveRelayApproval({ MIDAD_RELAY_APPROVED_TASK_ID: "all" }),
    /approved_task_id_invalid/
  );
});
