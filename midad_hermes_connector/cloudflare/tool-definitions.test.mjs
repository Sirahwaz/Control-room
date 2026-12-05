import test from "node:test";
import assert from "node:assert/strict";
import { toolDefinitions } from "./tool-definitions.mjs";

test("read tools declare truthful MCP safety annotations", () => {
  const tools = toolDefinitions(false);
  assert.deepEqual(tools.map(({ name }) => name), ["hermes_device_status", "hermes_task_status"]);
  for (const tool of tools) {
    assert.deepEqual(tool.annotations, {
      readOnlyHint: true,
      openWorldHint: true,
      destructiveHint: false
    });
  }
});

test("task submission is write-capable and remains explicitly non-destructive", () => {
  const tools = toolDefinitions(true);
  const submit = tools.find(({ name }) => name === "hermes_run_task");
  assert.ok(submit);
  assert.deepEqual(submit.annotations, {
    readOnlyHint: false,
    openWorldHint: true,
    destructiveHint: false
  });
  assert.equal(submit.inputSchema.properties.task.maxLength, 4000);
});
