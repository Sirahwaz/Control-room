import test from "node:test";
import assert from "node:assert/strict";
import { createProtectedResourceMetadata } from "./protected-resource-metadata.mjs";

test("protected resource metadata advertises read and task-write scopes", () => {
  const metadata = createProtectedResourceMetadata({
    resource: "https://midad-hermes-connector.midadbot.workers.dev/mcp",
    issuer: "https://midad-hermes-connector.midadbot.workers.dev"
  });

  assert.deepEqual(metadata, {
    resource: "https://midad-hermes-connector.midadbot.workers.dev/mcp",
    authorization_servers: ["https://midad-hermes-connector.midadbot.workers.dev"],
    scopes_supported: ["mcp:read", "mcp:task:write"],
    bearer_methods_supported: ["header"],
    resource_name: "MIDAD Hermes Agent"
  });
});
