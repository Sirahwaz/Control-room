const MCP_RESOURCE_SCOPES = Object.freeze(["mcp:read", "mcp:task:write"]);

export function buildMcpResourceMetadata({ resource, issuer }) {
  return {
    resource,
    authorization_servers: [issuer],
    resource_name: "MIDAD Hermes Agent",
    scopes_supported: [...MCP_RESOURCE_SCOPES]
  };
}
