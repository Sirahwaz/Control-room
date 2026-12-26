export function buildMcpResourceMetadata({ resource, issuer }) {
  return {
    resource,
    authorization_servers: [issuer],
    resource_name: "MIDAD Hermes Agent"
  };
}
