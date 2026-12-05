import test from "node:test";
import assert from "node:assert/strict";
import { toolDefinitions } from "./tool-definitions.mjs";

test("all tools advertise their own OAuth security schemes before scope upgrade", () => {
  const tools = toolDefinitions(false);
  assert.deepEqual(tools.map(({ name }) => name), [
    "hermes_device_status",
    "hermes_task_status",
    "hermes_run_task"
  ]);
  for (const tool of tools) {
    assert.ok(Array.isArray(tool._meta.securitySchemes));
    assert.equal(tool._meta.securitySchemes[0].type, "oauth2");
  }
  assert.deepEqual(tools[0]._meta.securitySchemes, [
    { type: "oauth2", scopes: ["mcp:read"] }
  ]);
  assert.deepEqual(tools[1]._meta.securitySchemes, [
    { type: "oauth2", scopes: ["mcp:read"] }
  ]);
  assert.deepEqual(tools[2]._meta.securitySchemes, [
    { type: "oauth2", scopes: ["mcp:read", "mcp:task:write"] }
  ]);
});

test("read tools declare truthful non-destructive annotations", () => {
  const tools = toolDefinitions(false);
  for (const tool of tools.filter(({ name }) => name !== "hermes_run_task")) {
    assert.deepEqual(tool.annotations, {
      readOnlyHint: true,
      openWorldHint: false,
      destructiveHint: false
    });
  }
});

test("task submission remains write-capable and explicitly non-destructive", () => {
  const submit = toolDefinitions(false).find(({ name }) => name === "hermes_run_task");
  assert.ok(submit);
  assert.deepEqual(submit.annotations, {
    readOnlyHint: false,
    openWorldHint: true,
    destructiveHint: false
  });
  assert.equal(submit.inputSchema.properties.task.maxLength, 4000);
});
