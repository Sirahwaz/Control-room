import os, { homedir } from "node:os";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const CAPABILITIES = ["hermes-agent-execution", "hermes-api-loopback"];
const AGENT_VERSION = "midad-hermes-relay-0.1.0";
const HEARTBEAT_INTERVAL_MS = 15_000;
const LEASE_RENEW_INTERVAL_MS = 20_000;
const POLL_INTERVAL_MS = 2_500;

function readHermesApiKey() {
  try {
    const content = readFileSync(join(homedir(), ".hermes", ".env"), "utf8");
    const line = content.split(/\r?\n/).find(value => /^\s*API_SERVER_KEY\s*=/.test(value));
    if (!line) return "";
    return line.replace(/^\s*API_SERVER_KEY\s*=\s*/, "").trim().replace(/^([\'"])(.*)\1$/, "$2");
  } catch {
    return "";
  }
}

export function validateRelayConfig(env = process.env) {
  const continuityRaw = String(env.MIDAD_CONTINUITY_URL || "").trim();
  const nodeId = String(env.MIDAD_NODE_ID || "").trim();
  const nodeToken = String(env.MIDAD_NODE_TOKEN || "").trim();
  const hermesRaw = String(env.HERMES_API_URL || "http://127.0.0.1:8642").trim();
  const hermesApiKey = String(env.HERMES_API_KEY || env.API_SERVER_KEY || readHermesApiKey()).trim();

  let continuity, hermes;
  try { continuity = new URL(continuityRaw); } catch { throw new Error("continuity_url_must_be_https"); }
  if (continuity.protocol !== "https:" || continuity.username || continuity.password ||
      continuity.search || continuity.hash) throw new Error("continuity_url_must_be_https");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(nodeId)) {
    throw new Error("node_id_invalid");
  }
  if (nodeToken.length < 32) throw new Error("node_token_required");
  try { hermes = new URL(hermesRaw); } catch { throw new Error("hermes_api_must_be_loopback"); }
  if (hermes.protocol !== "http:" || hermes.hostname !== "127.0.0.1" ||
      hermes.port !== "8642" || (hermes.pathname !== "/" && hermes.pathname !== "") ||
      hermes.username || hermes.password || hermes.search || hermes.hash) {
    throw new Error("hermes_api_must_be_loopback");
  }
  if (hermesApiKey.length < 32) throw new Error("hermes_api_key_required");
  return {
    continuityUrl: continuity.origin,
    nodeId,
    nodeToken,
    hermesApiUrl: "http://127.0.0.1:8642",
    hermesApiKey,
  };
}

export function buildHeartbeat({ cpuCount = os.cpus()?.length || 1, memoryMb = Math.floor(os.totalmem() / 1048576) } = {}) {
  return {
    cpu_cores: Math.max(1, Number(cpuCount) || 1),
    memory_mb: Math.max(256, Math.floor(Number(memoryMb) || 256)),
    available_slots: 1,
    cost_per_hour_usd: 0,
    cost_estimate_verified: true,
    capabilities: [...CAPABILITIES],
    agent_version: AGENT_VERSION,
    encrypted_session_store: false,
  };
}

const APPROVED_TASK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function resolveRelayApproval(env = process.env) {
  const taskId = String(env.MIDAD_RELAY_APPROVED_TASK_ID || "").trim();
  if (!taskId) return null;
  if (!APPROVED_TASK_ID.test(taskId)) throw new Error("approved_task_id_invalid");
  return taskId;
}

export function buildApprovedTaskClaim(taskId) {
  if (taskId === null || taskId === undefined || taskId === "") return null;
  if (typeof taskId !== "string" || !APPROVED_TASK_ID.test(taskId)) {
    throw new Error("approved_task_id_invalid");
  }
  return {
    task_id: taskId,
    workload: "HERMES_TASK",
    lease_ttl_seconds: 90,
  };
}

export function extractHermesReply(payload) {
  const choice = payload?.choices?.[0];
  const finishReason = choice?.finish_reason;
  if (!choice || !["stop", "length"].includes(finishReason)) {
    throw new Error("hermes_execution_not_successful");
  }
  const content = choice.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("hermes_response_empty");
  }
  return content.slice(0, 8000);
}

async function requestJson(url, { method = "GET", headers = {}, body, timeoutMs = 20_000, signal } = {}) {
  const response = await fetch(url, {
    method,
    headers: {
      accept: "application/json",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: signal || AbortSignal.timeout(timeoutMs),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("http_" + response.status);
  return data;
}

function createRelay(config) {
  const ledgerHeaders = {
    authorization: "Bearer " + config.nodeToken,
    "x-midad-node-id": config.nodeId,
  };
  const ledgerPost = (path, body) => requestJson(config.continuityUrl + path, {
    method: "POST", headers: ledgerHeaders, body, timeoutMs: 15_000,
  });
  const heartbeat = () => ledgerPost("/v1/nodes/heartbeat", buildHeartbeat());

  async function execute(task) {
    const taskId = task?.task_id;
    const leaseToken = task?.lease_token;
    const taskText = task?.payload?.task;
    if (typeof taskId !== "string" || typeof leaseToken !== "string" ||
        typeof taskText !== "string" || !taskText.trim()) {
      throw new Error("claimed_task_invalid");
    }

    const controller = new AbortController();
    let leaseLost = false;
    let renewInFlight = false;
    const renewTimer = setInterval(async () => {
      if (renewInFlight || leaseLost) return;
      renewInFlight = true;
      try {
        await ledgerPost("/v1/tasks/renew", {
          task_id: taskId, lease_token: leaseToken, lease_ttl_seconds: 90,
        });
      } catch {
        leaseLost = true;
        controller.abort();
      } finally {
        renewInFlight = false;
      }
    }, LEASE_RENEW_INTERVAL_MS);

    try {
      const userContent = task.payload.context
        ? taskText + "\n\nContext (JSON):\n" + JSON.stringify(task.payload.context)
        : taskText;
      const response = await requestJson(config.hermesApiUrl + "/v1/chat/completions", {
        method: "POST",
        headers: {
          authorization: "Bearer " + config.hermesApiKey,
          "Idempotency-Key": taskId,
        },
        body: {
          model: "hermes-agent",
          messages: [{ role: "user", content: userContent }],
          stream: false,
        },
        timeoutMs: 300_000,
        signal: controller.signal,
      });
      if (leaseLost) throw new Error("task_lease_lost");
      const reply = extractHermesReply(response);
      await ledgerPost("/v1/tasks/complete", {
        task_id: taskId,
        lease_token: leaseToken,
        result: {
          response: reply,
          finish_reason: response.choices[0].finish_reason,
          model: "hermes-agent",
        },
      });
      console.log("Hermes task completed:", taskId);
    } catch (error) {
      if (!leaseLost) {
        try {
          await ledgerPost("/v1/tasks/fail", {
            task_id: taskId,
            lease_token: leaseToken,
            retryable: false,
            reason: "HERMES_EXECUTION_FAILED",
          });
        } catch {}
      }
      console.error("Hermes task did not complete:", taskId, leaseLost ? "lease_lost" : "execution_failed");
      if (error?.name === "AbortError") return;
    } finally {
      clearInterval(renewTimer);
    }
  }

  return { heartbeat, ledgerPost, execute };
}

export async function runRelay(env = process.env) {
  const config = validateRelayConfig(env);
  const relay = createRelay(config);
  let stopping = false;
  let heartbeatInFlight = false;

  const heartbeatTimer = setInterval(async () => {
    if (heartbeatInFlight || stopping) return;
    heartbeatInFlight = true;
    try { await relay.heartbeat(); }
    catch { console.error("Hermes relay heartbeat failed; check device enrollment and network."); }
    finally { heartbeatInFlight = false; }
  }, HEARTBEAT_INTERVAL_MS);

  const stop = () => { stopping = true; clearInterval(heartbeatTimer); };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  try {
    await relay.heartbeat();
    console.log("MIDAD Hermes relay connected. Device:", config.nodeId);
    const approvedTaskId = resolveRelayApproval(env);
    if (!approvedTaskId) {
      console.log("Hermes relay is heartbeat-only; no task claim is authorized.");
      while (!stopping) {
        await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS));
      }
    } else {
      const claim = await relay.ledgerPost(
        "/v1/tasks/claim",
        buildApprovedTaskClaim(approvedTaskId)
      );
      if (claim.task) await relay.execute(claim.task);
      else console.log("Approved task is not eligible; no other task was claimed.");
      stopping = true;
    }
  } finally {
    clearInterval(heartbeatTimer);
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runRelay().catch(error => {
    console.error("Hermes relay stopped:", error?.message || "configuration_error");
    process.exitCode = 1;
  });
}
