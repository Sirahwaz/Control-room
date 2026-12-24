import test from "node:test";
import assert from "node:assert/strict";
import { buildMcpResourceMetadata } from "./resource-metadata.mjs";

test("protected-resource metadata advertises both read and task-write scopes", () => {
  assert.deepEqual(
    buildMcpResourceMetadata({
      resource: "https://midad-hermes-connector.midadbot.workers.dev/mcp",
      issuer: "https://midad-hermes-connector.midadbot.workers.dev"
    }),
    {
      resource: "https://midad-hermes-connector.midadbot.workers.dev/mcp",
      authorization_servers: ["https://midad-hermes-connector.midadbot.workers.dev"],
      resource_name: "MIDAD Hermes Agent",
      scopes_supported: ["mcp:read", "mcp:task:write"]
    }
  );
});
