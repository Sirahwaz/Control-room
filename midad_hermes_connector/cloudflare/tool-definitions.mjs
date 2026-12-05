export function toolDefinitions(canWrite) {
  const readSecurity = { securitySchemes: [{ type: "oauth2", scopes: ["mcp:read"] }] };
  const writeSecurity = { securitySchemes: [{ type: "oauth2", scopes: ["mcp:read", "mcp:task:write"] }] };
  const tools = [
    {
      name: "hermes_device_status",
      description: "Read the authenticated user's paired Hermes device state, capabilities and heartbeat age.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
      _meta: readSecurity
    },
    {
      name: "hermes_task_status",
      description: "Read status and redacted result of one Hermes task belonging to the authenticated user.",
      inputSchema: { type: "object", properties: { task_id: { type: "string", format: "uuid" } }, required: ["task_id"], additionalProperties: false },
      annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
      _meta: readSecurity
    }
  ];
  if (canWrite) tools.push({
    name: "hermes_run_task",
    description: "Submit a bounded task to the authenticated user's paired OnDev Hermes agent. High-impact or irreversible tasks remain subject to approval by the device runtime.",
    inputSchema: {
      type: "object",
      properties: {
        task: { type: "string", minLength: 1, maxLength: 4000 },
        context: { type: "object" }
      },
      required: ["task"],
      additionalProperties: false
    },
    annotations: { readOnlyHint: false, openWorldHint: true, destructiveHint: false },
    _meta: writeSecurity
  });
  return tools;
}
