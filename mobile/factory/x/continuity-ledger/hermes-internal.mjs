const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HERMES_CAPABILITIES = ["hermes-agent-execution", "hermes-api-loopback"];

export function normalizeHermesInternalRequest(path, body = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("HERMES_INTERNAL_BODY_INVALID");
  }
  if (path === "/internal/hermes/nodes/status") {
    if (Object.keys(body).some(key => key !== "owner_id") ||
        typeof body.owner_id !== "string" || !UUID.test(body.owner_id)) {
      throw new Error("HERMES_NODE_STATUS_OWNER_INVALID");
    }
    return { owner_id: body.owner_id };
  }
  if (path === "/internal/hermes/nodes/enroll") {
    const allowed = new Set(["node_id", "owner_id", "consent_confirmed", "capabilities"]);
    if (Object.keys(body).some(key => !allowed.has(key)) ||
        typeof body.node_id !== "string" || !UUID.test(body.node_id) ||
        typeof body.owner_id !== "string" || !UUID.test(body.owner_id) ||
        body.consent_confirmed !== true ||
        !Array.isArray(body.capabilities) ||
        body.capabilities.length !== HERMES_CAPABILITIES.length ||
        HERMES_CAPABILITIES.some(capability => !body.capabilities.includes(capability))) {
      throw new Error("HERMES_NODE_ENROLLMENT_POLICY_REJECTED");
    }
    return {
      node_id: body.node_id,
      owner_id: body.owner_id,
      consent_confirmed: true,
      capabilities: [...HERMES_CAPABILITIES]
    };
  }
  throw new Error("HERMES_INTERNAL_ROUTE_NOT_ALLOWED");
}

function parseList(value) {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? parsed.filter(item => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function summarizeHermesNodes(rows, ownerId, nowMs = Date.now()) {
  if (typeof ownerId !== "string" || !UUID.test(ownerId)) {
    throw new Error("HERMES_NODE_STATUS_OWNER_INVALID");
  }
  const nodes = (Array.isArray(rows) ? rows : [])
    .filter(row => row && row.owner_id === ownerId && !row.revoked_at_ms)
    .filter(row => HERMES_CAPABILITIES.every(capability =>
      parseList(row.enrolled_capabilities_json).includes(capability)
    ))
    .map(row => {
      const capabilities = parseList(row.capabilities_json);
      const heartbeatAt = Number(row.heartbeat_at_ms || 0);
      const heartbeatAge = heartbeatAt > 0 ? Math.max(0, Math.floor((nowMs - heartbeatAt) / 1000)) : null;
      const fresh = heartbeatAge !== null && heartbeatAge <= 45;
      const eligible = row.state === "READY" && fresh &&
        HERMES_CAPABILITIES.every(capability => capabilities.includes(capability));
      return {
        node_id: row.node_id,
        state: String(row.state || "UNKNOWN"),
        capabilities,
        enrolled_capabilities: HERMES_CAPABILITIES,
        agent_version: typeof row.agent_version === "string" ? row.agent_version : null,
        heartbeat_age_seconds: heartbeatAge,
        eligible
      };
    });
  return {
    paired: nodes.length > 0,
    eligible: nodes.some(node => node.eligible),
    nodes
  };
}
