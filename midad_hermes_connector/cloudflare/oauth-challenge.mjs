function quote(value) {
  return String(value)
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("\r", " ")
    .replaceAll("\n", " ");
}

export function oauthRequiredToolResult({ resourceMetadataUrl, description, scopes = [] }) {
  const challenge = [
    'Bearer resource_metadata="' + quote(resourceMetadataUrl) + '"',
    'error="insufficient_scope"',
    'error_description="' + quote(description) + '"',
    ...(scopes.length ? ['scope="' + quote(scopes.join(" ")) + '"'] : [])
  ].join(", ");
  return {
    isError: true,
    content: [{ type: "text", text: description }],
    _meta: { "mcp/www_authenticate": [challenge] }
  };
}
