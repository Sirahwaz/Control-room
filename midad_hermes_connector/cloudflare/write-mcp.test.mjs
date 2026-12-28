import test from "node:test";
import assert from "node:assert/strict";
import { createWriteMcpHandler, writeToolDefinitions } from "./write-mcp.mjs";

const token = "midad-write-test-token-1234567890-abcdef";
const owner = "123e4567-e89b-42d3-a456-426614174000";

function request(body, authorization = `Bearer ${token}`) {
  return new Request("https://example.test/mcp-write", {
    method: "POST",
    headers: { authorization, "content-type": "application/json" },
    body: JSON.stringify(body)
  });
}

test("write endpoint exposes only the task submission tool", () => {
  assert.deepEqual(writeToolDefinitions().map(tool => tool.name), ["hermes_run_task"]);
});

test("rejects missing and incorrect bearer tokens before enqueue", async () => {
  let calls = 0;
  const handler = createWriteMcpHandler({
    getToken: () => token,
    getOwnerId: () => owner,
    enqueueTask: async () => { calls++; return {}; }
  });
  const missing = await handler(request({ jsonrpc: "2.0", id: 1, method: "tools/list" }, ""));
  const wrong = await handler(request({ jsonrpc: "2.0", id: 2, method: "tools/list" }, "Bearer wrong-token-1234567890-abcdefghijklmnopqrstuvwxyz"));
  assert.equal(missing.status, 401);
  assert.equal(wrong.status, 401);
  assert.equal(calls, 0);
});

test("refuses to start when the owner binding or secret is not configured", async () => {
  const handler = createWriteMcpHandler({
    getToken: () => "",
    getOwnerId: () => owner,
    enqueueTask: async () => ({})
  });
  const response = await handler(request({ jsonrpc: "2.0", id: 1, method: "tools/list" }));
  assert.equal(response.status, 503);
});

test("returns only hermes_run_task in tools/list", async () => {
  const handler = createWriteMcpHandler({
    getToken: () => token,
    getOwnerId: () => owner,
    enqueueTask: async () => ({})
  });
  const response = await handler(request({ jsonrpc: "2.0", id: 1, method: "tools/list" }));
  const payload = await response.json();
  assert.deepEqual(payload.result.tools.map(tool => tool.name), ["hermes_run_task"]);
});

test("enqueues a task using the configured owner identity", async () => {
  let submitted;
  const handler = createWriteMcpHandler({
    getToken: () => token,
    getOwnerId: () => owner,
    enqueueTask: async envelope => { submitted = envelope; return { task_id: envelope.task_id, state: "QUEUED" }; }
  });
  const response = await handler(request({
    jsonrpc: "2.0", id: 7, method: "tools/call",
    params: { name: "hermes_run_task", arguments: { task: "inspect current relay state" } }
  }));
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(submitted.owner_id, owner);
  assert.equal(submitted.payload.task, "inspect current relay state");
  assert.equal(payload.result.structuredContent.state, "QUEUED");
});

test("rejects read tools and malformed task input", async () => {
  const handler = createWriteMcpHandler({
    getToken: () => token,
    getOwnerId: () => owner,
    enqueueTask: async () => { throw new Error("should_not_enqueue"); }
  });
  const read = await handler(request({
    jsonrpc: "2.0", id: 1, method: "tools/call",
    params: { name: "hermes_device_status", arguments: {} }
  }));
  const malformed = await handler(request({
    jsonrpc: "2.0", id: 2, method: "tools/call",
    params: { name: "hermes_run_task", arguments: { task: " " } }
  }));
  assert.equal((await read.json()).error.code, -32602);
  assert.equal((await malformed.json()).error.code, -32000);
});
