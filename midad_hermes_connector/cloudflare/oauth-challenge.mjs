function quote(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\\r\\n]/g, " ");
}

export function oauthRequiredToolResult({ resourceMetadataUrl, description }) {
  const challenge = [
    `Bearer resource_metadata="${quote(resourceMetadataUrl)}"`,
    'error="insufficient_scope"',
    `error_description="${quote(description)}"`
  ].join(", ");
  return {
    isError: true,
    content: [{ type: "text", text: description }],
    _meta: { "mcp/www_authenticate": [challenge] }
  };
}
