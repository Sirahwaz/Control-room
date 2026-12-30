import { WorkerEntrypoint } from "cloudflare:workers";
import {
  OAuthAuthorizationServer,
  OAuthResourceServer,
  insufficientScope
} from "@cloudflare/workers-oauth-provider";
import {
  createHermesTaskEnvelope,
  createHermesTaskStatusQuery,
  parseMcpRequest
} from "./shared/contracts.mjs";
import { redactHermesOutput } from "../policy.mjs";
import { oauthRequiredToolResult } from "./oauth-challenge.mjs";
import { classifyApprovalFailure } from "./oauth-approval-errors.mjs";
import { authorizationSuccessResponse } from "./authorization-response.mjs";
import { toolDefinitions } from "./tool-definitions.mjs";
import { buildMcpResourceMetadata } from "./resource-metadata.mjs";
import { createWriteMcpHandler } from "./write-mcp.mjs";

const READ_SCOPE = "mcp:read";
const WRITE_SCOPE = "mcp:task:write";
const OAUTH_SCOPES = [READ_SCOPE, WRITE_SCOPE, "offline_access"];
const PROTOCOL_VERSIONS = new Set([
  "2025-03-26", "2025-06-18", "2025-11-25"
]);
const MAX_MCP_BODY = 64 * 1024;

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers
    }
  });
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function safeHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.hash ? url : null;
  } catch {
    return null;
  }
}

function runtimeConfig(env) {
  const issuer = safeHttpsUrl(env.MIDAD_OAUTH_ISSUER);
  const resource = safeHttpsUrl(env.MIDAD_MCP_RESOURCE);
  const supabase = safeHttpsUrl(env.SUPABASE_URL);
  if (!issuer || issuer.pathname !== "/" || issuer.search ||
      !resource || resource.origin !== issuer.origin || resource.pathname !== "/mcp" || resource.search ||
      !supabase || supabase.pathname !== "/" || supabase.search) {
    throw new Error("CONNECTOR_PUBLIC_URLS_NOT_CONFIGURED");
  }
  if (!env.OAUTH_KV || typeof env.OAUTH_KV.get !== "function") throw new Error("OAUTH_KV_BINDING_MISSING");
  if (!env.CONTINUITY_LEDGER || typeof env.CONTINUITY_LEDGER.fetch !== "function") throw new Error("CONTINUITY_LEDGER_BINDING_MISSING");
  if (typeof env.SUPABASE_ANON_KEY !== "string" || env.SUPABASE_ANON_KEY.length < 20) throw new Error("SUPABASE_ANON_KEY_MISSING");
  if (typeof env.MIDAD_HERMES_INTERNAL_KEY !== "string" || env.MIDAD_HERMES_INTERNAL_KEY.length < 32) throw new Error("MIDAD_HERMES_INTERNAL_KEY_MISSING");
  return { issuer: issuer.origin, resource: resource.toString().replace(/\/$/, ""), supabase: supabase.origin };
}

function makeOAuthServer(env, config) {
  return new OAuthAuthorizationServer({
    issuer: config.issuer,
    authorizeEndpoint: `${config.issuer}/authorize`,
    resources: [config.resource],
    scopesSupported: OAUTH_SCOPES,
    accessTokenTTL: 3600,
    refreshTokenTTL: 30 * 24 * 60 * 60,
    clientIdMetadataDocumentEnabled: true,
    clientIdMetadataDocumentFallback: { maxAgeSeconds: 6 * 60 * 60 },
    cookiePrefix: "__Host-midad-hermes-"
  });
}

function makeMcpResourceServer(oauth, config) {
  return new OAuthResourceServer({
    resourceMetadata: buildMcpResourceMetadata({
      resource: config.resource,
      issuer: config.issuer
    }),
    requiredScopes: [READ_SCOPE],
    validateToken: env => (resource, token) => oauth.validateToken(resource, token, env),
    handler: {
      fetch: (request, env, ctx) => handleMcp(request, env, ctx, config)
    }
  });
}

async function supabaseAuthRequest(env, config, path, body, { redirectTo } = {}) {
  const url = new URL(`${config.supabase}/auth/v1/${path}`);
  if (redirectTo) url.searchParams.set("redirect_to", redirectTo);
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "apikey": env.SUPABASE_ANON_KEY,
      "content-type": "application/json",
      "cache-control": "no-store"
    },
    body: JSON.stringify(body)
  });
  let data = {};
  try { data = await response.json(); } catch {}
  if (!response.ok) {
    const allowed = new Set(["invalid_credentials", "email_not_confirmed", "user_already_exists", "weak_password", "signup_disabled"]);
    const error = allowed.has(data.error_code) ? data.error_code :
      (response.status === 429 ? "rate_limited" : "authentication_failed");
    return { ok: false, status: response.status === 429 ? 429 : 401, error };
  }
  return { ok: true, data };
}

async function readSupabaseUser(env, config, accessToken) {
  if (typeof accessToken !== "string" || accessToken.length < 32 || accessToken.length > 8192) {
    throw new Error("SUPABASE_SESSION_REQUIRED");
  }
  const response = await fetch(`${config.supabase}/auth/v1/user`, {
    headers: {
      "apikey": env.SUPABASE_ANON_KEY,
      "authorization": `Bearer ${accessToken}`,
      "cache-control": "no-store"
    }
  });
  if (!response.ok) throw new Error("SUPABASE_SESSION_INVALID");
  const user = await response.json();
  if (typeof user.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(user.id)) {
    throw new Error("SUPABASE_USER_ID_INVALID");
  }
  return { id: user.id, email: typeof user.email === "string" ? user.email : null };
}

function htmlResponse(markup, extraHeaders = new Headers()) {
  const headers = new Headers(extraHeaders);
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "no-store");
  headers.set("content-security-policy", "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "no-referrer");
  return new Response(markup, { status: 200, headers });
}

function renderAuthorizePage({ handle, description, scopes, error = "" }) {
  const title = escapeHtml(description.clientName);
  const host = escapeHtml(description.redirectHost);
  const clientDomain = description.clientDomain
    ? `<p class="domain">Verified client domain: <strong>${escapeHtml(description.clientDomain)}</strong></p>`
    : "";
  const scopeHtml = scopes.map(scope =>
    `<label class="scope"><input type="checkbox" name="scope" value="${escapeHtml(scope)}" checked> <span><strong>${escapeHtml(scope)}</strong><small>${scope === READ_SCOPE ? "Read paired Hermes device and task status." : scope === WRITE_SCOPE ? "Submit a task to your paired Hermes device." : "Keep the authorization active using refresh tokens."}</small></span></label>`
  ).join("");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Authorize MIDAD Hermes</title>
<style>
:root{color-scheme:dark;font-family:system-ui,sans-serif;background:#101318;color:#edf0f4}body{margin:0;display:grid;min-height:100vh;place-items:center}.card{box-sizing:border-box;width:min(94vw,520px);padding:26px;border:1px solid #333b46;border-radius:18px;background:#191f27}h1{font-size:22px;margin:0 0 8px}p{color:#bbc4d0;line-height:1.5}.domain{font-size:13px}.scope{display:flex;gap:12px;padding:12px 0;border-top:1px solid #303844}.scope small{display:block;color:#aeb8c4;margin-top:4px}input[type=email],input[type=password]{box-sizing:border-box;width:100%;padding:12px;margin:6px 0 12px;border:1px solid #485362;border-radius:9px;background:#0e131a;color:white}button{padding:12px 16px;border:0;border-radius:9px;background:#d9e4f2;color:#111923;font-weight:700;margin:8px 8px 0 0}button.secondary{background:#394657;color:#f0f3f7}.error{color:#ffb2a8;min-height:22px}.fine{font-size:12px;color:#91a0b0}
</style><main class="card"><h1>Authorize MIDAD Hermes</h1><p><strong>${title}</strong> requests access to your MIDAD Hermes agent. The approved redirect host is <strong>${host}</strong>.</p>${clientDomain}<p>Choose the permissions to grant. You can deny access at any time.</p><div id="status" class="error">${escapeHtml(error)}</div>
<section id="login"><label>Email<input id="email" type="email" autocomplete="username" required></label><label>Password<input id="password" type="password" autocomplete="current-password" required></label><button id="signin">Sign in</button><button id="signup" class="secondary">Create MIDAD account</button><p class="fine">Your password is sent only to your Supabase Auth endpoint. Session tokens remain in this page's memory and are not stored by this connector.</p></section>
<section id="permissions" hidden><h2>Requested permissions</h2>${scopeHtml}<button id="approve">Allow access</button><button id="deny" class="secondary">Deny</button></section>
<script>
const handle=${JSON.stringify(handle)};
let accessToken=null;
const statusNode=document.getElementById("status");
const login=document.getElementById("login");
const permissions=document.getElementById("permissions");
function showError(message){statusNode.textContent=message;}
async function auth(path){
 const email=document.getElementById("email").value.trim();
 const password=document.getElementById("password").value;
 if(!email||!password){showError("Enter your email and password.");return;}
 const response=await fetch(path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email,password})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok){showError(data.error||"Authentication failed.");return;}
 if(data.confirmation_required){showError("Check your email to confirm the new MIDAD account, then return to ChatGPT and retry authorization.");return;}
 accessToken=data.access_token;
 if(!accessToken){showError("No active Supabase session was returned.");return;}
 login.hidden=true;permissions.hidden=false;statusNode.textContent="Signed in. Review the requested permissions.";
}
document.getElementById("signin").onclick=()=>auth("/auth/login").catch(()=>showError("Sign-in service unavailable."));
document.getElementById("signup").onclick=()=>auth("/auth/signup").catch(()=>showError("Sign-up service unavailable."));
document.getElementById("approve").onclick=async()=>{
 if(!accessToken){showError("Sign in first.");return;}
 const button=document.getElementById("approve");
 button.disabled=true;
 const scope=[...document.querySelectorAll('input[name="scope"]:checked')].map(input=>input.value);
 try{
  const response=await fetch("/authorize/approve",{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+accessToken},body:JSON.stringify({handle,scope})});
  const data=await response.json().catch(()=>({}));
  if(response.ok&&typeof data.redirect_to==="string"){
   showError("Authorization complete. Returning to Codex...");
   location.assign(data.redirect_to);
   return;
  }
  showError(data.error||"Authorization failed. Start a new authorization from Codex.");
 }catch{
  showError("The authorization response could not be received. Start a new authorization from Codex; do not press Allow again.");
 }finally{
  if(!statusNode.textContent.startsWith("Authorization complete."))button.disabled=false;
 }
};
document.getElementById("deny").onclick=async()=>{
 const response=await fetch("/authorize/deny",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({handle})});
 if(response.redirected){location.assign(response.url);return;}
 const locationHeader=response.headers.get("location");
 if(locationHeader){location.assign(locationHeader);return;}
 showError("The authorization request could not be denied.");
};
</script></main></html>`;
}

function bearerToken(request) {
  const value = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(value);
  return match ? match[1] : null;
}

async function authorizePage(request, env, config, oauth) {
  try {
    const api = oauth.getOAuthApi(env);
    const authRequest = await api.parseAuthRequest(request);
    const description = await api.describeConsent(authRequest);
    const transaction = await api.beginConsent(authRequest);
    const headers = new Headers(transaction.headers);
    return htmlResponse(renderAuthorizePage({
      handle: transaction.handle,
      description,
      scopes: authRequest.scope.filter(scope => OAUTH_SCOPES.includes(scope))
    }), headers);
  } catch (error) {
    return json({ error: "authorization_request_invalid", detail: String(error?.message || "").slice(0, 160) }, 400);
  }
}

async function approveAuthorization(request, env, config, oauth) {
  let phase = "request_validation";
  try {
    const body = await request.json();
    if (!body || typeof body.handle !== "string" || body.handle.length > 256 ||
        !Array.isArray(body.scope) || body.scope.length > OAUTH_SCOPES.length ||
        body.scope.some(scope => !OAUTH_SCOPES.includes(scope))) {
      return json({ error: "consent_payload_invalid" }, 422);
    }
    phase = "supabase_session";
    const user = await readSupabaseUser(env, config, bearerToken(request));
    const api = oauth.getOAuthApi(env);
    phase = "approve_consent";
    const approved = await api.approveConsent(request, body.handle, { scope: body.scope });
    phase = "complete_authorization";
    const completed = await api.completeAuthorization({
      request: approved.request,
      userId: user.id,
      metadata: { email: user.email },
      scope: approved.request.scope,
      props: { userId: user.id, email: user.email }
    });
    return authorizationSuccessResponse(approved, completed);
  } catch (error) {
    const failure = classifyApprovalFailure(error, phase);
    console.error("MIDAD_OAUTH_APPROVAL_FAILED", {
      phase,
      category: failure.category,
      errorName: typeof error?.name === "string" ? error.name.slice(0, 64) : "UnknownError"
    });
    return json({ error: failure.error }, failure.status);
  }
}

async function denyAuthorization(request, env, oauth) {
  try {
    const body = await request.json();
    if (!body || typeof body.handle !== "string" || body.handle.length > 256) return json({ error: "consent_handle_invalid" }, 422);
    const denied = await oauth.getOAuthApi(env).denyConsent(request, body.handle);
    const headers = new Headers(denied.headers);
    headers.set("location", denied.redirectTo);
    return new Response(null, { status: 302, headers });
  } catch {
    return json({ error: "consent_not_completed" }, 400);
  }
}

async function handleLogin(request, env, config) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  if (!body || typeof body.email !== "string" || body.email.length > 320 ||
      typeof body.password !== "string" || body.password.length < 8 || body.password.length > 1024) {
    return json({ error: "email_and_password_required" }, 422);
  }
  const result = await supabaseAuthRequest(env, config, "token?grant_type=password", {
    email: body.email.trim(), password: body.password
  });
  if (!result.ok) return json({ error: result.error }, result.status);
  if (typeof result.data.access_token !== "string") return json({ error: "supabase_session_missing" }, 401);
  return json({ access_token: result.data.access_token }, 200);
}

async function handleSignup(request, env, config) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  if (!body || typeof body.email !== "string" || body.email.length > 320 ||
      typeof body.password !== "string" || body.password.length < 8 || body.password.length > 1024) {
    return json({ error: "email_and_password_required" }, 422);
  }
  const result = await supabaseAuthRequest(env, config, "signup", {
    email: body.email.trim(),
    password: body.password
  }, { redirectTo: `${config.issuer}/auth/confirmed` });
  if (!result.ok) return json({ error: result.error }, result.status);
  if (typeof result.data.access_token === "string") return json({ access_token: result.data.access_token }, 201);
  return json({ confirmation_required: true }, 202);
}

async function postLedger(env, path, body) {
  if (!env.CONTINUITY_LEDGER || !env.MIDAD_HERMES_INTERNAL_KEY) throw new Error("CONTINUITY_RELAY_NOT_CONFIGURED");
  const response = await env.CONTINUITY_LEDGER.fetch(new Request(`https://continuity.internal${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-midad-hermes-key": env.MIDAD_HERMES_INTERNAL_KEY,
      "cache-control": "no-store"
    },
    body: JSON.stringify(body)
  }));
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "CONTINUITY_REQUEST_FAILED");
  return data;
}

function mcpResult(id, result) {
  return json({ jsonrpc: "2.0", id, result });
}

function mcpError(id, code, message) {
  return json({ jsonrpc: "2.0", id, error: { code, message } });
}

async function handleToolCall(request, env, ctx, name, args) {
  const authUserId = ctx.auth?.userId;
  const propsUserId = ctx.props?.userId;
  if (typeof authUserId !== "string" || authUserId !== propsUserId) {
    return { isError: true, content: [{ type: "text", text: "Verified MIDAD owner binding is missing." }] };
  }
  if (name === "hermes_device_status") {
    const status = await postLedger(env, "/internal/hermes/nodes/status", { owner_id: authUserId });
    return { structuredContent: status, content: [{ type: "text", text: JSON.stringify(status) }] };
  }
  if (name === "hermes_task_status") {
    const query = createHermesTaskStatusQuery({ authUserId, propsUserId, taskId: args?.task_id });
    const status = await postLedger(env, "/internal/hermes/tasks/status", query);
    return { structuredContent: status, content: [{ type: "text", text: JSON.stringify(status) }] };
  }
  if (name === "hermes_run_task") {
    const envelope = createHermesTaskEnvelope({
      authUserId,
      propsUserId,
      task: args?.task,
      context: args?.context
    });
    const created = await postLedger(env, "/internal/hermes/tasks/enqueue", envelope);
    return {
      structuredContent: { task_id: created.task_id, state: created.state || "QUEUED", workload: "HERMES_TASK" },
      content: [{ type: "text", text: JSON.stringify({ task_id: created.task_id, state: created.state || "QUEUED", workload: "HERMES_TASK" }) }]
    };
  }
  return { isError: true, content: [{ type: "text", text: "Unknown MIDAD Hermes tool." }] };
}

async function handleMcp(request, env, ctx, config) {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { allow: "POST, OPTIONS" } });
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_MCP_BODY) return json({ error: "request_too_large" }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: "invalid_json" }, 400); }
  const parsed = parseMcpRequest(body);
  if (!parsed.valid) return mcpError(body?.id ?? null, -32600, parsed.error || "Invalid request");
  if (parsed.notification) return new Response(null, { status: 202 });

  const scopes = Array.isArray(ctx.auth?.scope) ? ctx.auth.scope : [];
  const canRead = scopes.includes(READ_SCOPE);
  const canWrite = scopes.includes(WRITE_SCOPE);
  if (parsed.method !== "initialize" && parsed.method !== "ping" && !canRead) {
    return insufficientScope(ctx.auth, [READ_SCOPE], "MIDAD Hermes read permission is required.");
  }

  try {
    switch (parsed.method) {
      case "initialize": {
        const requested = parsed.params?.protocolVersion;
        const protocolVersion = PROTOCOL_VERSIONS.has(requested) ? requested : "2026-07-28";
        return mcpResult(parsed.id, {
          protocolVersion,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "midad-hermes", version: "1.0.0" }
        });
      }
      case "ping":
        return mcpResult(parsed.id, {});
      case "tools/list":
        return mcpResult(parsed.id, { tools: toolDefinitions() });
      case "tools/call": {
        const name = parsed.params?.name;
        const args = parsed.params?.arguments ?? {};
        if (name === "hermes_run_task" && !canWrite) {
          return mcpResult(parsed.id, oauthRequiredToolResult({
            resourceMetadataUrl: config.issuer + "/.well-known/oauth-protected-resource/mcp",
            description: "MIDAD Hermes task submission permission is required.",
            scopes: [READ_SCOPE, WRITE_SCOPE]
          }));
        }
        if (!["hermes_device_status", "hermes_task_status", "hermes_run_task"].includes(name)) {
          return mcpError(parsed.id, -32602, "Unknown tool.");
        }
        if (!args || typeof args !== "object" || Array.isArray(args)) {
          return mcpError(parsed.id, -32602, "Tool arguments must be an object.");
        }
        const result = await handleToolCall(request, env, ctx, name, args);
        return mcpResult(parsed.id, result);
      }
      default:
        return mcpError(parsed.id, -32601, "Method not found.");
    }
  } catch (error) {
    const message = redactHermesOutput(String(error?.message || "MIDAD Hermes request failed"), { maxChars: 240 });
    return mcpError(parsed.id, -32000, message);
  }
}

export default class MidadHermesConnector extends WorkerEntrypoint {
  async fetch(request) {
    let config;
    try { config = runtimeConfig(this.env); }
    catch (error) {
      if (new URL(request.url).pathname === "/health") {
        return json({ ok: false, state: "CONFIGURATION_REQUIRED", error: error.message }, 503);
      }
      return json({ error: "MIDAD_HERMES_CONNECTOR_NOT_CONFIGURED", detail: error.message }, 503);
    }

    const oauth = makeOAuthServer(this.env, config);
    const url = new URL(request.url);
    if (url.pathname === "/health") return json({ ok: true, service: "midad-hermes-connector", state: "CONFIGURED" });
    if (url.pathname === "/authorize" && request.method === "GET") {
      return authorizePage(request, this.env, config, oauth);
    }
    if (url.pathname === "/authorize/approve" && request.method === "POST") {
      return approveAuthorization(request, this.env, config, oauth);
    }
    if (url.pathname === "/authorize/deny" && request.method === "POST") {
      return denyAuthorization(request, this.env, oauth);
    }
    if (url.pathname === "/auth/login" && request.method === "POST") {
      return handleLogin(request, this.env, config);
    }
    if (url.pathname === "/auth/signup" && request.method === "POST") {
      return handleSignup(request, this.env, config);
    }
    if (url.pathname === "/auth/confirmed" && request.method === "GET") {
      return htmlResponse("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>MIDAD account confirmed</title><h1>MIDAD account email confirmed</h1><p>Return to ChatGPT and retry the MIDAD Hermes connection.</p>");
    }
    if (url.pathname === "/mcp-write") {
      const handleWriteMcp = createWriteMcpHandler({
        getToken: () => this.env.MIDAD_HERMES_WRITE_TOKEN,
        getOwnerId: () => this.env.MIDAD_HERMES_WRITE_OWNER_ID,
        enqueueTask: envelope => postLedger(this.env, "/internal/hermes/tasks/enqueue", envelope)
      });
      return handleWriteMcp(request);
    }
    if (url.pathname === "/mcp" || url.pathname.startsWith("/.well-known/oauth-protected-resource")) {
      const resource = makeMcpResourceServer(oauth, config);
      return resource.fetch(request, this.env, this.ctx);
    }
    return oauth.fetch(request, this.env, this.ctx);
  }
}
