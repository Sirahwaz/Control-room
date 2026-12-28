import { createHermesTaskEnvelope, parseMcpRequest } from "./shared/contracts.mjs";
import { redactHermesOutput } from "../policy.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_MCP_BODY = 64 * 1024;
const PROTOCOL_VERSIONS = new Set(["2025-03-26", "2025-06-18", "2025-11-25", "2026-07-28"]);

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}

function mcpResult(id, result) {
  return json({ jsonrpc: "2.0", id, result });
}

function mcpError(id, code, message) {
  return json({ jsonrpc: "2.0", id, error: { code, message } });
}

async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

async function constantTimeEqual(left, right) {
  const [a, b] = await Promise.all([digest(left), digest(right)]);
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];
  return mismatch === 0;
}

async function bearerMatches(request, expectedToken) {
  if (typeof expectedToken !== "string" || expectedToken.length < 32 || expectedToken.length > 512) return false;
  const header = request.headers.get("authorization") || "";
  const match = /^Bearer ([A-Za-z0-9._~+\/-]+)$/i.exec(header);
  if (!match || match[1].length < 32 || match[1].length > 512) return false;
  return constantTimeEqual(match[1], expectedToken);
}

export function writeToolDefinitions() {
  return [{
    name: "hermes_run_task",
    description: "Submit one bounded task to the owner's paired Hermes device. Device-side approval remains required before execution.",
    inputSchema: {
      type: "object",
      properties: {
        task: { type: "string", minLength: 1, maxLength: 4000 },
        context: { type: "object" }
      },
      required: ["task"],
      additionalProperties: false
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false }
  }];
}

export function createWriteMcpHandler({ getToken, getOwnerId, enqueueTask }) {
  if (typeof getToken !== "function" || typeof getOwnerId !== "function" || typeof enqueueTask !== "function") {
    throw new TypeError("write_mcp_dependencies_required");
  }

  return async function handleWriteMcp(request) {
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { allow: "POST" } });
    }

    const token = getToken();
    const ownerId = getOwnerId();
    if (typeof token !== "string" || token.length < 32 || token.length > 512 ||
        typeof ownerId !== "string" || !UUID.test(ownerId)) {
      return json({ error: "write_endpoint_not_configured" }, 503);
    }
    if (!await bearerMatches(request, token)) {
      return json({ error: "unauthorized" }, 401, { "www-authenticate": 'Bearer realm="midad-hermes-write"' });
    }

    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_MCP_BODY) return json({ error: "request_too_large" }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return json({ error: "invalid_json" }, 400); }
    const parsed = parseMcpRequest(body);
    if (!parsed.valid) return mcpError(body?.id ?? null, -32600, parsed.error || "Invalid request");
    if (parsed.notification) return new Response(null, { status: 202 });

    try {
      switch (parsed.method) {
        case "initialize": {
          const requested = parsed.params?.protocolVersion;
          const protocolVersion = PROTOCOL_VERSIONS.has(requested) ? requested : "2025-11-25";
          return mcpResult(parsed.id, {
            protocolVersion,
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: "midad-hermes-write", version: "1.0.0" }
          });
        }
        case "ping":
          return mcpResult(parsed.id, {});
        case "tools/list":
          return mcpResult(parsed.id, { tools: writeToolDefinitions() });
        case "tools/call": {
          if (parsed.params?.name !== "hermes_run_task") return mcpError(parsed.id, -32602, "Unknown or unauthorized tool.");
          const args = parsed.params?.arguments ?? {};
          if (!args || typeof args !== "object" || Array.isArray(args)) {
            return mcpError(parsed.id, -32602, "Tool arguments must be an object.");
          }
          const envelope = createHermesTaskEnvelope({
            authUserId: ownerId,
            propsUserId: ownerId,
            task: args.task,
            context: args.context
          });
          const created = await enqueueTask(envelope);
          const result = {
            task_id: created.task_id || envelope.task_id,
            state: created.state || "QUEUED",
            workload: "HERMES_TASK"
          };
          return mcpResult(parsed.id, {
            structuredContent: result,
            content: [{ type: "text", text: JSON.stringify(result) }]
          });
        }
        default:
          return mcpError(parsed.id, -32601, "Method not found.");
      }
    } catch (error) {
      const message = redactHermesOutput(String(error?.message || "MIDAD Hermes request failed"), { maxChars: 240 });
      return mcpError(parsed.id, -32000, message);
    }
  };
}
