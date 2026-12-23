const RESOURCE_SCOPES = Object.freeze(["mcp:read", "mcp:task:write"]);

export function createProtectedResourceMetadata({ resource, issuer }) {
  return {
    resource,
    authorization_servers: [issuer],
    scopes_supported: [...RESOURCE_SCOPES],
    bearer_methods_supported: ["header"],
    resource_name: "MIDAD Hermes Agent"
  };
}
