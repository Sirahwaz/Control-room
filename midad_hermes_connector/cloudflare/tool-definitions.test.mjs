import test from "node:test";
import assert from "node:assert/strict";
import { toolDefinitions } from "./tool-definitions.mjs";

test("read tools are OAuth-protected and scoped to the authenticated private account", () => {
  const tools = toolDefinitions(false);
  assert.deepEqual(tools.map(({ name }) => name), ["hermes_device_status", "hermes_task_status"]);
  for (const tool of tools) {
    assert.deepEqual(tool.annotations, {
      readOnlyHint: true,
      openWorldHint: false,
      destructiveHint: false
    });
    assert.deepEqual(tool._meta.securitySchemes, [
      { type: "oauth2", scopes: ["mcp:read"] }
    ]);
  }
});

test("task submission requires both read and task-write OAuth scopes", () => {
  const tools = toolDefinitions(true);
  const submit = tools.find(({ name }) => name === "hermes_run_task");
  assert.ok(submit);
  assert.deepEqual(submit.annotations, {
    readOnlyHint: false,
    openWorldHint: true,
    destructiveHint: false
  });
  assert.deepEqual(submit._meta.securitySchemes, [
    { type: "oauth2", scopes: ["mcp:read", "mcp:task:write"] }
  ]);
  assert.equal(submit.inputSchema.properties.task.maxLength, 4000);
});
