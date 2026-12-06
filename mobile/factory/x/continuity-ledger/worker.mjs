import { closeBrowserRunSession, createBrowserRunLiveView, runBrowserRunSmoke, validateBrowserRunTarget } from './browser-run-runtime.mjs';
import { dispatchGitHubWorkflow } from './github-dispatch.mjs';
import { initVaultSchema, handleVaultAdmin, handleVaultNode } from './vault-service.mjs';
import { normalizeHermesInternalRequest, summarizeHermesNodes } from './hermes-internal.mjs';
import { GITHUB_ACTIONS_OIDC_POLICY, verifyGitHubActionsOidcToken } from './github-oidc.mjs';

const WORKLOADS = new Set(['CPU_BATCH', 'WEBGPU_BATCH', 'BROWSER_SESSION', 'HERMES_TASK', 'SINGLE']);
const SECRET_KEY = /(?:secret|token|password|private[_-]?key|mnemonic|seed|authorization|cookie)/i;
const SECRET_VALUE_PATTERNS = [
  /\b(?:sk-or-|sk-)[A-Za-z0-9_-]{20,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{24,}/i,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
];
const BROWSER_USER_GATEWAY_URL = 'https://froegigfmpmvtecztfbf.supabase.co/functions/v1/midad_browser_agent_gateway';
const BROWSER_UI_ALLOWED_ORIGINS = new Set([
  'https://sirahwaz.github.io',
  'https://appassets.androidplatform.net',
]);
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonNegative = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const validId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);

function response(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
}
async function sha256(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function constantTimeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) return false;
  let mismatch = 0;
  for (let i = 0; i < left.length; i += 1) mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return mismatch === 0;
}
function randomHex(size = 32) {
  return [...crypto.getRandomValues(new Uint8Array(size))].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function containsSensitive(value, depth = 0) {
  if (depth > 12) return true;
  if (Array.isArray(value)) return value.some(item => containsSensitive(item, depth + 1));
  if (typeof value === 'string') return SECRET_VALUE_PATTERNS.some(pattern => pattern.test(value));
  if (!isRecord(value)) return false;
  return Object.entries(value).some(([key, child]) => SECRET_KEY.test(key) || containsSensitive(child, depth + 1));
}
function redactHermesText(value) {
  return String(value).slice(0, 8000)
    .replace(/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/gi, '[REDACTED_PRIVATE_KEY]')
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g, '[REDACTED_TOKEN]')
    .replace(/\b(password|passcode|api[_-]?key|secret|access[_ -]?token|refresh[_ -]?token|authorization)\s*[:=]\s*(?:Bearer\s+)?(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1=[REDACTED]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/gi, 'Bearer [REDACTED]');
}
function redactHermesResult(value, depth = 0) {
  if (depth > 8) return '[TRUNCATED]';
  if (typeof value === 'string') return redactHermesText(value);
  if (Array.isArray(value)) return value.slice(0, 100).map(item => redactHermesResult(item, depth + 1));
  if (!isRecord(value)) return value;
  const output = {};
  for (const [key, child] of Object.entries(value).slice(0, 64)) {
    output[key] = (SECRET_KEY.test(key) || /(?:api[_-]?key|credential)/i.test(key)) ? '[REDACTED]' : redactHermesResult(child, depth + 1);
  }
  return output;
}
function requiredCapabilities(task) {
  const workload = {
    CPU_BATCH: ['cpu-batch'],
    WEBGPU_BATCH: ['webgpu-compute'],
    BROWSER_SESSION: ['interactive-browser-execution', 'persistent-browser-session', 'encrypted-session-store'],
    HERMES_TASK: ['hermes-agent-execution', 'hermes-api-loopback'],
    SINGLE: ['generic-execution'],
  }[task.workload];
  return [...new Set([...workload, ...task.required_capabilities])];
}
async function validateBrowserCheckpoint(task, value) {
  if (task.workload !== 'BROWSER_SESSION') return { ok: true, checkpoint: value };
  if (!isRecord(value)) return { ok: false, code: 'CHECKPOINT_INVALID' };
  const payload = JSON.parse(task.payload_json || '{}');
  const expectedProfileId = payload.profile_id;
  const allowedKeys = new Set(['taskId', 'profileId', 'state', 'updatedAt', 'evidenceRefs', 'action', 'actions', 'action_cursor']);
  if (Object.keys(value).some(key => !allowedKeys.has(key))) {
    return { ok: false, code: 'CHECKPOINT_FIELDS_INVALID' };
  }
  if (!validId(expectedProfileId) || value.taskId !== task.task_id || value.profileId !== expectedProfileId) {
    return { ok: false, code: 'CHECKPOINT_IDENTITY_MISMATCH' };
  }
  if (!['running', 'paused'].includes(value.state)) {
    return { ok: false, code: 'CHECKPOINT_STATE_INVALID' };
  }
  if (typeof value.updatedAt !== 'number' || !Number.isFinite(value.updatedAt) || value.updatedAt < 0) {
    return { ok: false, code: 'CHECKPOINT_TIMESTAMP_INVALID' };
  }
  const refs = value.evidenceRefs ?? [];
  if (!Array.isArray(refs) || refs.some(ref =>
    typeof ref !== 'string' ||
    ref.length > 256 ||
    !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,255}$/.test(ref) ||
    /^https?:\/\//i.test(ref)
  )) {
    return { ok: false, code: 'CHECKPOINT_EVIDENCE_REFS_INVALID' };
  }
  const checkpoint = {
    taskId: value.taskId,
    profileId: value.profileId,
    state: value.state,
    updatedAt: value.updatedAt,
    evidenceRefs: refs.slice(0, 20),
  };

  if (value.actions !== undefined || value.action_cursor !== undefined) {
    const plan = payload.action_plan;
    if (value.action !== undefined || !Array.isArray(plan) || plan.length < 1 || plan.length > 8 ||
        !Array.isArray(value.actions) || value.actions.length !== plan.length ||
        !Number.isInteger(value.action_cursor) || value.action_cursor < 0 || value.action_cursor > plan.length) {
      return { ok: false, code: 'ACTION_PLAN_CHECKPOINT_INVALID' };
    }
    const normalizedActions = [];
    for (let index = 0; index < plan.length; index += 1) {
      const planned = plan[index];
      const action = value.actions[index];
      if (!isRecord(planned) || !isRecord(planned.operator_command) ||
          !isRecord(action) || action.actionId !== planned.action_id ||
          action.operation !== planned.operator_command.action) {
        return { ok: false, code: 'ACTION_PLAN_IDENTITY_MISMATCH' };
      }
      const checked = await validateBrowserCheckpoint(task, {
        taskId: value.taskId, profileId: value.profileId, state: value.state,
        updatedAt: value.updatedAt, evidenceRefs: [], action,
      });
      if (!checked.ok) return checked;
      normalizedActions.push(checked.checkpoint.action);
    }
    const completedPrefix = normalizedActions.findIndex(action => action.status !== 'succeeded');
    const expectedCursor = completedPrefix === -1 ? normalizedActions.length : completedPrefix;
    if (value.action_cursor !== expectedCursor ||
        normalizedActions.slice(0, value.action_cursor).some(action => action.status !== 'succeeded') ||
        normalizedActions.slice(value.action_cursor + (value.action_cursor < normalizedActions.length ? 1 : 0))
          .some(action => action.status !== 'pending')) {
      return { ok: false, code: 'ACTION_PLAN_CURSOR_INVALID' };
    }
    if (value.action_cursor < normalizedActions.length &&
        !['pending', 'running'].includes(normalizedActions[value.action_cursor].status)) {
      return { ok: false, code: 'ACTION_PLAN_CURSOR_INVALID' };
    }
    checkpoint.actions = normalizedActions;
    checkpoint.action_cursor = value.action_cursor;
  }
  if (value.action !== undefined) {
    const action = value.action;
    const actionKeys = new Set(['actionId', 'idempotencyKey', 'operation', 'status', 'result']);
    if (!isRecord(action) || Object.keys(action).some(key => !actionKeys.has(key)) ||
        !validId(action.actionId) || !/^[a-f0-9]{64}$/.test(action.idempotencyKey || '') ||
        !['status','inspect','wait_for_selector','navigate','start_session','stop_session','click','fill','submit_form','operator_hint'].includes(action.operation) ||
        !['pending','running','succeeded','failed','reconciliation_required'].includes(action.status)) {
      return { ok: false, code: 'ACTION_CHECKPOINT_INVALID' };
    }
    const expectedKey = await sha256(canonical({
      taskId: task.task_id, profileId: expectedProfileId,
      actionId: action.actionId, operation: action.operation,
    }));
    if (action.idempotencyKey !== expectedKey) {
      return { ok: false, code: 'ACTION_CHECKPOINT_IDEMPOTENCY_KEY_MISMATCH' };
    }
    if (action.status === 'succeeded') {
      const result = action.result;
      const safeResultKeys = new Set(['status','action','account_id','platform_key','host','session_storage','authenticated','http_status','text_chars','value_length','url','title','text_sha256','code','reason']);
      if (!isRecord(result) || Object.keys(result).some(key => !safeResultKeys.has(key)) ||
          containsSensitive(result) || JSON.stringify(result).length > 12000) {
        return { ok: false, code: 'ACTION_CHECKPOINT_RESULT_INVALID' };
      }
      for (const key of ['status','action','account_id','platform_key','host','session_storage','title','code','reason']) {
        if (result[key] !== undefined && (typeof result[key] !== 'string' ||
            result[key].length > (key === 'title' ? 200 : key === 'code' || key === 'reason' ? 300 : 120))) {
          return { ok: false, code: 'ACTION_CHECKPOINT_RESULT_INVALID' };
        }
      }
      if (result.authenticated !== undefined && typeof result.authenticated !== 'boolean') {
        return { ok: false, code: 'ACTION_CHECKPOINT_RESULT_INVALID' };
      }
      for (const key of ['http_status','text_chars','value_length']) {
        if (result[key] !== undefined && (!Number.isInteger(result[key]) || result[key] < 0 || result[key] > 30000)) {
          return { ok: false, code: 'ACTION_CHECKPOINT_RESULT_INVALID' };
        }
      }
      if (result.text_sha256 !== undefined && !/^[a-f0-9]{64}$/.test(result.text_sha256)) {
        return { ok: false, code: 'ACTION_CHECKPOINT_RESULT_INVALID' };
      }
      if (result.url !== undefined) {
        try {
          const parsed = new URL(result.url);
          if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password ||
              parsed.search || parsed.hash || parsed.port && parsed.port !== '443' ||
              /(?:token|secret|session|auth|reset|verify|code|key|password|otp|signature)/i.test(decodeURIComponent(parsed.pathname)) ||
              result.url !== parsed.origin + parsed.pathname) {
            return { ok: false, code: 'ACTION_CHECKPOINT_RESULT_INVALID' };
          }
        } catch {
          return { ok: false, code: 'ACTION_CHECKPOINT_RESULT_INVALID' };
        }
      }
    } else if (action.result !== undefined) {
      return { ok: false, code: 'ACTION_CHECKPOINT_RESULT_STATE_INVALID' };
    }
    checkpoint.action = {
      actionId: action.actionId,
      idempotencyKey: action.idempotencyKey,
      operation: action.operation,
      status: action.status,
      ...(action.result !== undefined ? { result: action.result } : {}),
    };
  }
  return { ok: true, checkpoint };
}
function rows(cursor) {
  return cursor && typeof cursor.toArray === 'function' ? cursor.toArray() : [];
}
function normalizeWakeEvent(value) {
  if (!isRecord(value) || value.v !== 1 || !validId(value.event_id) ||
      !validId(value.task_id) || !validId(value.owner_id)) {
    throw new Error('INVALID_WAKE_EVENT');
  }
  return { v: 1, event_id: value.event_id, task_id: value.task_id, owner_id: value.owner_id };
}

export class MidadContinuityLedger {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS enrolled_nodes (
        node_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, token_hash TEXT NOT NULL,
        consent_confirmed INTEGER NOT NULL CHECK(consent_confirmed=1),
        state TEXT NOT NULL, enrolled_capabilities_json TEXT NOT NULL, capabilities_json TEXT NOT NULL,
        agent_version TEXT, browser_runtime_version TEXT,
        cpu_cores REAL NOT NULL DEFAULT 0, memory_mb INTEGER NOT NULL DEFAULT 0,
        available_slots INTEGER NOT NULL DEFAULT 0, cost_per_hour_usd REAL NOT NULL DEFAULT 0,
        cost_verified INTEGER NOT NULL DEFAULT 0, encrypted_session_store INTEGER NOT NULL DEFAULT 0,
        heartbeat_at_ms INTEGER, revoked_at_ms INTEGER, created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS continuity_tasks (
        task_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, idempotency_key TEXT NOT NULL UNIQUE,
        payload_hash TEXT NOT NULL, payload_json TEXT NOT NULL, workload TEXT NOT NULL,
        required_capabilities_json TEXT NOT NULL, min_cpu_cores REAL NOT NULL, min_memory_mb INTEGER NOT NULL,
        units INTEGER NOT NULL, estimated_seconds_per_unit REAL NOT NULL, max_cost_usd REAL NOT NULL,
        retry_mode TEXT NOT NULL, max_attempts INTEGER NOT NULL, attempt INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL, available_at_ms INTEGER NOT NULL, lease_owner TEXT,
        lease_token_hash TEXT, lease_expires_at_ms INTEGER, checkpoint_json TEXT, result_json TEXT,
        created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS continuity_tasks_claim_idx
        ON continuity_tasks(owner_id,status,available_at_ms,lease_expires_at_ms,created_at_ms);
      CREATE TABLE IF NOT EXISTS continuity_events (
        event_id INTEGER PRIMARY KEY AUTOINCREMENT, task_id TEXT NOT NULL, event_type TEXT NOT NULL,
        actor_id TEXT NOT NULL, event_json TEXT NOT NULL, created_at_ms INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS continuity_events_task_idx ON continuity_events(task_id,event_id);
      CREATE TABLE IF NOT EXISTS browser_run_ui_sessions (
        session_id TEXT PRIMARY KEY, owner_scope_hash TEXT NOT NULL,
        target_id TEXT NOT NULL, target_host TEXT NOT NULL, page_title TEXT NOT NULL DEFAULT '',
        created_at_ms INTEGER NOT NULL, closed_at_ms INTEGER
      );
      CREATE INDEX IF NOT EXISTS browser_run_ui_owner_idx
        ON browser_run_ui_sessions(owner_scope_hash,closed_at_ms,created_at_ms);
      CREATE UNIQUE INDEX IF NOT EXISTS browser_run_ui_one_active_owner_idx
        ON browser_run_ui_sessions(owner_scope_hash) WHERE closed_at_ms IS NULL;
      CREATE TABLE IF NOT EXISTS continuity_wake_outbox (
        event_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, owner_id TEXT NOT NULL,
        created_at_ms INTEGER NOT NULL, published_at_ms INTEGER
      );
      CREATE INDEX IF NOT EXISTS continuity_wake_outbox_pending_idx
        ON continuity_wake_outbox(published_at_ms,created_at_ms);
    `);
    initVaultSchema(this);
  }
  query(sql, ...args) { return rows(this.sql.exec(sql, ...args)); }
  one(sql, ...args) { return this.query(sql, ...args)[0] ?? null; }
  exec(sql, ...args) { return this.sql.exec(sql, ...args); }
  tx(fn) { return this.ctx.storage.transactionSync(fn); }
  event(taskId, type, actor, data = {}) {
    this.exec('INSERT INTO continuity_events(task_id,event_type,actor_id,event_json,created_at_ms) VALUES(?,?,?,?,?)',
      taskId, type, actor, JSON.stringify(data), Date.now());
  }
  async adminAuth(req) {
    const expected = this.env.MIDAD_LEDGER_ADMIN_KEY;
    const supplied = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (typeof expected !== 'string' || expected.length < 32 || supplied.length < 32) return false;
    return constantTimeEqual(await sha256(supplied), await sha256(expected));
  }
  async hermesInternalAuth(req) {
    const expected = this.env.MIDAD_HERMES_INTERNAL_KEY;
    const supplied = req.headers.get('x-midad-hermes-key') || '';
    if (typeof expected !== 'string' || expected.length < 32 || supplied.length < 32) return false;
    return constantTimeEqual(await sha256(supplied), await sha256(expected));
  }
  async nodeAuth(req) {
    const nodeId = req.headers.get('x-midad-node-id') || '';
    const supplied = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!validId(nodeId) || supplied.length < 32) return null;
    const node = this.one('SELECT * FROM enrolled_nodes WHERE node_id=? AND revoked_at_ms IS NULL AND consent_confirmed=1', nodeId);
    if (!node) return null;

    // Existing owner-enrolled nodes keep their established one-time bearer token.
    // The dedicated Actions CPU node is OIDC-only and never accepts the legacy bearer path.
    if (node.node_id !== GITHUB_ACTIONS_OIDC_POLICY.nodeId &&
        constantTimeEqual(await sha256(supplied), node.token_hash)) return node;

    // GitHub OIDC is deliberately limited to the dedicated, CPU-only Actions node.
    if (node.node_id !== GITHUB_ACTIONS_OIDC_POLICY.nodeId ||
        node.owner_id !== GITHUB_ACTIONS_OIDC_POLICY.ownerId ||
        JSON.stringify(JSON.parse(node.enrolled_capabilities_json || '[]')) !== JSON.stringify([GITHUB_ACTIONS_OIDC_POLICY.capability])) {
      return null;
    }
    try {
      const claims = await verifyGitHubActionsOidcToken(supplied);
      if (node.owner_id !== 'github:' + String(claims.repository_owner_id)) return null;
      return node;
    } catch {
      return null;
    }
  }
  async body(req) {
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > 65536) throw new Error('BODY_TOO_LARGE');
    let value;
    try { value = JSON.parse(raw); } catch { throw new Error('INVALID_JSON'); }
    if (!isRecord(value)) throw new Error('JSON_OBJECT_REQUIRED');
    for (const key of ['payload', 'checkpoint', 'result']) {
      if (isRecord(value[key]) && containsSensitive(value[key])) throw new Error('SENSITIVE_FIELDS_NOT_ALLOWED');
    }
    return value;
  }
  async browserUiAuth(req, body) {
    const origin = req.headers.get('origin') || '';
    if (!BROWSER_UI_ALLOWED_ORIGINS.has(origin)) return { ok: false, status: 403, error: 'BROWSER_UI_ORIGIN_NOT_ALLOWED' };
    const sessionToken = typeof body.session_token === 'string' ? body.session_token : '';
    if (sessionToken.length < 32 || sessionToken.length > 200) {
      return { ok: false, status: 401, error: 'MIDAD_SESSION_REQUIRED' };
    }
    try {
      const upstream = await fetch(BROWSER_USER_GATEWAY_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify({
          action: 'user_bridge',
          subaction: 'capabilities',
          token: sessionToken,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const result = await upstream.json().catch(() => ({}));
      if (!upstream.ok || result?.ok !== true) {
        const status = upstream.status === 401 ? 401 : upstream.status === 403 ? 403 : 503;
        return { ok: false, status, error: status === 401 ? 'MIDAD_SESSION_EXPIRED' : 'MIDAD_BROWSER_AUTH_REJECTED' };
      }
      const ownerScopeHash = typeof result?.owner_scope_hash === 'string' ? result.owner_scope_hash : '';
      if (!/^[a-f0-9]{64}$/.test(ownerScopeHash)) {
        return { ok: false, status: 503, error: 'MIDAD_BROWSER_OWNER_SCOPE_MISSING' };
      }
      return { ok: true, ownerScopeHash };
    } catch {
      return { ok: false, status: 503, error: 'MIDAD_BROWSER_AUTH_UNAVAILABLE' };
    }
  }
  async browserUi(req, path, body) {
    const auth = await this.browserUiAuth(req, body);
    if (!auth.ok) return response(auth.status, { ok: false, error: auth.error });
    if (!this.env.BROWSER) return response(503, { ok: false, error: 'BROWSER_RUN_BINDING_MISSING' });

    if (path === '/v1/browser/ui/status') {
      const row = this.one(
        'SELECT session_id,target_id,target_host,page_title,created_at_ms FROM browser_run_ui_sessions WHERE owner_scope_hash=? AND closed_at_ms IS NULL ORDER BY created_at_ms DESC LIMIT 1',
        auth.ownerScopeHash,
      );
      if (!row) return response(200, { ok: true, active: false, runtime: 'cloudflare-browser-run' });
      if (typeof this.env.BROWSER.getSession === 'function') {
        const active = await this.env.BROWSER.getSession(row.session_id).catch(() => null);
        if (!active) {
          this.exec('UPDATE browser_run_ui_sessions SET closed_at_ms=? WHERE session_id=? AND closed_at_ms IS NULL',
            Date.now(), row.session_id);
          return response(200, { ok: true, active: false, runtime: 'cloudflare-browser-run', expired: true });
        }
      }
      return response(200, {
        ok: true, active: true, runtime: 'cloudflare-browser-run',
        session_id: row.session_id, target_id: row.target_id, target_host: row.target_host,
        title: row.page_title, created_at_ms: row.created_at_ms,
      });
    }

    if (path === '/v1/browser/ui/start') {
      const targetUrl = typeof body.target_url === 'string' ? body.target_url.slice(0, 2048) : '';
      const rawHosts = Array.isArray(body.allowed_hosts) ? body.allowed_hosts : [];
      if (rawHosts.length < 1 || rawHosts.length > 20 ||
          rawHosts.some(host => typeof host !== 'string' || host.includes('*'))) {
        return response(422, { ok: false, error: 'EXPLICIT_EXACT_HOST_ALLOWLIST_REQUIRED' });
      }
      const allowedHosts = [...new Set(rawHosts.map(host => host.trim().toLowerCase()))];
      let normalizedUrl;
      try {
        normalizedUrl = validateBrowserRunTarget(targetUrl, allowedHosts);
      } catch (error) {
        const code = String(error?.message || 'TARGET_URL_INVALID').slice(0, 100);
        return response(422, { ok: false, error: code });
      }
      const active = this.one(
        'SELECT session_id,created_at_ms FROM browser_run_ui_sessions WHERE owner_scope_hash=? AND closed_at_ms IS NULL LIMIT 1',
        auth.ownerScopeHash,
      );
      if (active) {
        const liveSession = typeof this.env.BROWSER.getSession === 'function'
          ? await this.env.BROWSER.getSession(active.session_id).catch(() => null)
          : true;
        if (!liveSession) {
          this.exec('UPDATE browser_run_ui_sessions SET closed_at_ms=? WHERE session_id=? AND closed_at_ms IS NULL',
            Date.now(), active.session_id);
        } else {
          return response(409, { ok: false, error: 'BROWSER_RUN_SESSION_ALREADY_ACTIVE' });
        }
      }
      try {
        const result = await runBrowserRunSmoke({
          browserBinding: this.env.BROWSER,
          targetUrl: normalizedUrl,
          allowedHosts,
          keepAliveMs: 300000,
          liveViewUrlExpiresInMs: 300000,
          liveViewMode: 'tab',
        });
        const now = Date.now();
        try {
          this.exec(
            'INSERT INTO browser_run_ui_sessions(session_id,owner_scope_hash,target_id,target_host,page_title,created_at_ms,closed_at_ms) VALUES(?,?,?,?,?,?,NULL)',
            result.session_id, auth.ownerScopeHash, result.target_id,
            new URL(result.url).hostname, String(result.title || '').slice(0, 200), now,
          );
        } catch {
          try { await closeBrowserRunSession(this.env.BROWSER, result.session_id); } catch {}
          return response(503, { ok: false, error: 'BROWSER_SESSION_OWNERSHIP_PERSIST_FAILED' });
        }
        return response(201, {
          ok: true, active: true, runtime: 'cloudflare-browser-run',
          session_id: result.session_id, target_id: result.target_id,
          title: result.title, url: result.url, text_preview: result.text_preview,
          live_view_url: result.live_view_url, live_view_expires_in_ms: 300000,
          keep_alive_ms: 300000, created_at_ms: now,
        });
      } catch (error) {
        const code = String(error?.message || 'BROWSER_RUN_FAILED').slice(0, 120);
        const invalidInput = /^(TARGET_URL_INVALID|HTTPS_REQUIRED|URL_CREDENTIALS_FORBIDDEN|HTTPS_PORT_NOT_ALLOWED|ALLOWED_HOSTS_REQUIRED|ALLOWED_HOST_INVALID|HOST_NOT_ALLOWLISTED|PUBLIC_HOST_REQUIRED|BROWSER_REDIRECT_HOST_NOT_ALLOWLISTED|BROWSER_KEEP_ALIVE_INVALID|BROWSER_LIVE_VIEW_TTL_INVALID|BROWSER_LIVE_VIEW_MODE_INVALID)$/.test(code);
        return response(invalidInput ? 422 : 502, { ok: false, error: code });
      }
    }

    const sessionId = typeof body.session_id === 'string' ? body.session_id : '';
    if (!validId(sessionId)) return response(422, { ok: false, error: 'SESSION_ID_INVALID' });
    const row = this.one(
      'SELECT session_id,target_id FROM browser_run_ui_sessions WHERE session_id=? AND owner_scope_hash=? AND closed_at_ms IS NULL',
      sessionId, auth.ownerScopeHash,
    );
    if (!row) return response(404, { ok: false, error: 'BROWSER_RUN_SESSION_NOT_FOUND' });

    if (path === '/v1/browser/ui/refresh') {
      if (typeof this.env.BROWSER.getSession === 'function') {
        const active = await this.env.BROWSER.getSession(sessionId).catch(() => null);
        if (!active) {
          this.exec('UPDATE browser_run_ui_sessions SET closed_at_ms=? WHERE session_id=? AND closed_at_ms IS NULL',
            Date.now(), sessionId);
          return response(410, { ok: false, error: 'BROWSER_RUN_SESSION_EXPIRED' });
        }
      }
      try {
        const view = await createBrowserRunLiveView(this.env.BROWSER, sessionId, row.target_id, 'tab');
        return response(200, {
          ok: true, session_id: sessionId, live_view_url: view.live_view_url,
          live_view_expires_in_ms: 300000,
        });
      } catch {
        return response(502, { ok: false, error: 'BROWSER_LIVE_VIEW_REFRESH_FAILED' });
      }
    }

    if (path === '/v1/browser/ui/close') {
      try {
        const result = await closeBrowserRunSession(this.env.BROWSER, sessionId);
        this.exec('UPDATE browser_run_ui_sessions SET closed_at_ms=? WHERE session_id=? AND closed_at_ms IS NULL',
          Date.now(), sessionId);
        return response(200, { ok: true, active: false, status: result.status });
      } catch {
        return response(502, { ok: false, error: 'BROWSER_RUN_CLOSE_FAILED' });
      }
    }
    return response(404, { ok: false, error: 'NOT_FOUND' });
  }
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (req.method === 'GET' && path === '/health') {
      return response(200, {
        ok: true, service: 'midad-continuity-ledger', schema: 2,
        dispatch: this.env.CONTINUITY_WAKE_QUEUE ? 'queue-websocket-wake-with-pull-claim' : 'pull-claim-fallback',
        github_actions_dispatch: [this.env.MIDAD_GITHUB_APP_ID,this.env.MIDAD_GITHUB_INSTALLATION_ID,this.env.MIDAD_GITHUB_APP_PRIVATE_KEY].every(value => typeof value === 'string' && value.length > 0) ? 'configured' : 'not_configured',
        node_auth: 'github-actions-oidc-v1',
        oidc_subject_policy: GITHUB_ACTIONS_OIDC_POLICY.subjectPolicyVersion,
      });
    }
    if (req.method === 'GET' && path === '/v1/nodes/wake') {
      const node = await this.nodeAuth(req);
      if (!node) return response(401, { ok: false, error: 'ENROLLED_NODE_AUTH_REQUIRED' });
      if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
        return response(426, { ok: false, error: 'WEBSOCKET_UPGRADE_REQUIRED' });
      }
      if (node.state !== 'READY' || !node.heartbeat_at_ms || Date.now() - node.heartbeat_at_ms > 45000 || node.cost_verified !== 1) {
        return response(409, { ok: false, error: 'FRESH_READY_HEARTBEAT_REQUIRED' });
      }
      if (typeof WebSocketPair !== 'function' || typeof this.ctx.acceptWebSocket !== 'function') {
        return response(501, { ok: false, error: 'WEBSOCKET_RUNTIME_UNAVAILABLE' });
      }
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1], [`owner:${node.owner_id}`, `node:${node.node_id}`]);
      pair[1].serializeAttachment?.({ owner_id: node.owner_id, node_id: node.node_id });
      pair[1].send(JSON.stringify({ type: 'SYNC_REQUIRED', v: 1, owner_id: node.owner_id, pull_claim_required: true }));
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (req.method !== 'POST') return response(405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
    let body;
    try { body = await this.body(req); }
    catch (error) { return response(error.message === 'BODY_TOO_LARGE' ? 413 : 400, { ok: false, error: error.message }); }

    if (path === '/internal/wake') {
      const expected = this.env.MIDAD_WAKE_INTERNAL_KEY;
      const supplied = req.headers.get('x-midad-wake-key') || '';
      if (typeof expected !== 'string' || expected.length < 32 || supplied.length < 32 ||
          !constantTimeEqual(await sha256(supplied), await sha256(expected))) {
        return response(401, { ok: false, error: 'WAKE_INTERNAL_AUTH_REQUIRED' });
      }
      let event;
      try { event = normalizeWakeEvent(body); }
      catch { return response(422, { ok: false, error: 'WAKE_EVENT_INVALID' }); }
      const persisted = this.one(
        'SELECT event_id FROM continuity_wake_outbox WHERE event_id=? AND task_id=? AND owner_id=?',
        event.event_id, event.task_id, event.owner_id
      );
      if (!persisted) return response(404, { ok: false, error: 'WAKE_EVENT_NOT_FOUND' });
      const task = this.one('SELECT workload,status FROM continuity_tasks WHERE task_id=? AND owner_id=?', event.task_id, event.owner_id);
      if (!task) return response(404, { ok: false, error: 'WAKE_TASK_NOT_FOUND' });
      const broadcast = await this.broadcastWake(event);
      const broadcastBody = await broadcast.json();
      return response(200, {
        ok: true,
        event_id: event.event_id,
        delivered: broadcastBody.delivered,
        delivery: broadcastBody.delivery,
        workload: task.workload,
        runner_dispatchable: task.status === 'QUEUED' && task.workload === 'CPU_BATCH',
      });
    }
    if (path === '/internal/oidc/preflight') {
      const nodeId = req.headers.get('x-midad-node-id') || '';
      const supplied = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      if (nodeId !== GITHUB_ACTIONS_OIDC_POLICY.nodeId || supplied.length < 100) {
        return response(401, { ok: false, error: 'OIDC_PREFLIGHT_AUTH_REQUIRED' });
      }

      let claims;
      try {
        claims = await verifyGitHubActionsOidcToken(supplied);
      } catch (error) {
        const code = error instanceof Error && /^GITHUB_OIDC_[A-Z_]+$/.test(error.message)
          ? error.message
          : 'GITHUB_OIDC_VERIFICATION_FAILED';
        return response(401, { ok: false, error: code });
      }

      const node = this.one(
        'SELECT node_id,owner_id,consent_confirmed,enrolled_capabilities_json,revoked_at_ms FROM enrolled_nodes WHERE node_id=?',
        nodeId,
      );
      let capabilities = [];
      try { capabilities = JSON.parse(node?.enrolled_capabilities_json || '[]'); } catch {}
      return response(200, {
        ok: true,
        oidc_verified: true,
        node_registered: Boolean(node),
        node_owner_matches: Boolean(node && node.owner_id === GITHUB_ACTIONS_OIDC_POLICY.ownerId),
        node_consent_confirmed: Boolean(node && node.consent_confirmed === 1),
        node_not_revoked: Boolean(node && node.revoked_at_ms === null),
        node_capability_matches: JSON.stringify(capabilities) === JSON.stringify([GITHUB_ACTIONS_OIDC_POLICY.capability]),
        owner_claim_matches: Boolean(node && node.owner_id === 'github:' + String(claims.repository_owner_id)),
      });
    }
    if (path.startsWith('/v1/browser/ui/')) return this.browserUi(req, path, body);
    if (path.startsWith('/v1/vault/secrets/')) return handleVaultAdmin(this, path, req, body);
    if (path === '/internal/hermes/nodes/status' || path === '/internal/hermes/nodes/enroll') {
      if (!await this.hermesInternalAuth(req)) return response(401, { ok: false, error: 'HERMES_CONNECTOR_AUTH_REQUIRED' });
      try {
        const query = normalizeHermesInternalRequest(path, body);
        if (path === '/internal/hermes/nodes/enroll') return this.enroll(query);
        return this.hermesNodeStatus(query);
      } catch (error) {
        const fallback = path.endsWith('/enroll') ? 'HERMES_NODE_ENROLLMENT_INVALID' : 'HERMES_NODE_STATUS_INVALID';
        return response(422, { ok: false, error: String(error?.message || fallback) });
      }
    }
    if (path === '/internal/hermes/tasks/enqueue' || path === '/internal/hermes/tasks/status') {
      if (!await this.hermesInternalAuth(req)) return response(401, { ok: false, error: 'HERMES_CONNECTOR_AUTH_REQUIRED' });
      if (path === '/internal/hermes/tasks/status') return this.taskStatus(body);
      const allowed = new Set(['task_id', 'owner_id', 'idempotency_key', 'payload']);
      if (Object.keys(body).some(key => !allowed.has(key))) {
        return response(422, { ok: false, error: 'HERMES_CONNECTOR_TASK_FIELDS_INVALID' });
      }
      return this.enqueue({
        ...body,
        workload: 'HERMES_TASK',
        required_capabilities: [],
        min_cpu_cores: 0,
        min_memory_mb: 0,
        units: 1,
        estimated_seconds_per_unit: 1,
        max_cost_usd: 0,
        retry_mode: 'HUMAN_RECONCILIATION',
        max_attempts: 1,
      }, 'midad-hermes-connector');
    }
    if (['/v1/nodes/enroll', '/v1/nodes/revoke', '/v1/nodes/lookup', '/v1/tasks/enqueue', '/v1/tasks/status'].includes(path)) {
      if (!await this.adminAuth(req)) return response(401, { ok: false, error: 'ADMIN_AUTH_REQUIRED' });
      if (path === '/v1/nodes/enroll') return this.enroll(body);
      if (path === '/v1/nodes/revoke') return this.revoke(body);
      if (path === '/v1/nodes/lookup') return this.lookupNode(body);
      if (path === '/v1/tasks/status') return this.taskStatus(body);
      return this.enqueue(body);
    }
    if (path === '/v1/browser/run/smoke' || path === '/v1/browser/run/close') {
      if (!await this.adminAuth(req)) return response(401, { ok: false, error: 'ADMIN_AUTH_REQUIRED' });
      if (!this.env.BROWSER) return response(503, { ok: false, error: 'BROWSER_RUN_BINDING_MISSING' });
      if (path === '/v1/browser/run/smoke') {
        try {
          const result = await runBrowserRunSmoke({
            browserBinding: this.env.BROWSER,
            targetUrl: typeof body.target_url === 'string' ? body.target_url.slice(0, 2048) : '',
            allowedHosts: Array.isArray(body.allowed_hosts) ? body.allowed_hosts : [],
          });
          return response(200, { ok: true, ...result });
        } catch (error) {
          const code = String(error?.message || 'BROWSER_RUN_FAILED').slice(0, 200);
          const invalidInput = /^(TARGET_URL_INVALID|HTTPS_REQUIRED|URL_CREDENTIALS_FORBIDDEN|HTTPS_PORT_NOT_ALLOWED|ALLOWED_HOSTS_REQUIRED|ALLOWED_HOST_INVALID|HOST_NOT_ALLOWLISTED|PUBLIC_HOST_REQUIRED|BROWSER_REDIRECT_HOST_NOT_ALLOWLISTED)$/.test(code);
          return response(invalidInput ? 422 : 502, { ok: false, error: code });
        }
      }
      try {
        const result = await closeBrowserRunSession(this.env.BROWSER, body.session_id);
        return response(200, { ok: true, ...result });
      } catch (error) {
        const code = String(error?.message || 'BROWSER_RUN_CLOSE_FAILED').slice(0, 200);
        return response(code === 'SESSION_ID_INVALID' ? 422 : 502, { ok: false, error: code });
      }
    }
    const node = await this.nodeAuth(req);
    if (!node) return response(401, { ok: false, error: 'ENROLLED_NODE_AUTH_REQUIRED' });
    if (path === '/v1/nodes/heartbeat') return this.heartbeat(node, body);
    if (path === '/v1/tasks/claim') return this.claim(node, body);
    if (path === '/v1/tasks/renew') return this.renew(node, body);
    if (path === '/v1/tasks/checkpoint') return this.checkpoint(node, body);
    if (path === '/v1/tasks/complete') return this.complete(node, body);
    if (path === '/v1/tasks/fail') return this.fail(node, body);
    if (path.startsWith('/v1/vault/leases/')) return handleVaultNode(this, path, node, body);
    return response(404, { ok: false, error: 'NOT_FOUND' });
  }
  async lookupNode(body) {
    if (!isRecord(body) || Object.keys(body).some(key => key !== 'node_id') || !validId(body.node_id)) {
      return response(422, { ok: false, error: 'NODE_ID_INVALID' });
    }
    const row = this.one(
      'SELECT node_id,owner_id,state,consent_confirmed,revoked_at_ms FROM enrolled_nodes WHERE node_id=?',
      body.node_id,
    );
    if (!row) return response(404, { ok: false, error: 'NODE_NOT_FOUND' });
    return response(200, {
      ok: true,
      node: {
        node_id: row.node_id,
        owner_id: row.owner_id,
        state: String(row.state || 'UNKNOWN'),
        consent_confirmed: row.consent_confirmed === 1,
        revoked: row.revoked_at_ms !== null,
      },
    });
  }
  async enroll(body) {
    if (!validId(body.node_id) || !validId(body.owner_id) || body.consent_confirmed !== true) {
      return response(422, { ok: false, error: 'NODE_ID_OWNER_AND_EXPLICIT_CONSENT_REQUIRED' });
    }
    if (!Array.isArray(body.capabilities) || body.capabilities.length > 64 ||
        body.capabilities.some(x => typeof x !== 'string' || !/^[a-z0-9][a-z0-9._:-]{0,79}$/.test(x))) {
      return response(422, { ok: false, error: 'NODE_CAPABILITIES_INVALID' });
    }

    const oidcOnly = body.auth_mode === 'github-actions-oidc';
    if (body.auth_mode !== undefined && !oidcOnly) {
      return response(422, { ok: false, error: 'NODE_AUTH_MODE_INVALID' });
    }
    if ((body.node_id === GITHUB_ACTIONS_OIDC_POLICY.nodeId) !== oidcOnly) {
      return response(422, { ok: false, error: 'CPU_RUNNER_REQUIRES_GITHUB_OIDC_AUTH' });
    }
    if (oidcOnly && (
      body.owner_id !== GITHUB_ACTIONS_OIDC_POLICY.ownerId ||
      body.capabilities.length !== 1 ||
      body.capabilities[0] !== GITHUB_ACTIONS_OIDC_POLICY.capability
    )) {
      return response(422, { ok: false, error: 'GITHUB_OIDC_CPU_NODE_POLICY_MISMATCH' });
    }

    // OIDC node records retain only a random, unusable hash to preserve the common schema.
    // No long-lived bearer token is created, returned, stored in Actions, or logged.
    const token = randomHex();
    const digest = await sha256(token);
    const now = Date.now();
    this.tx(() => {
      this.exec(`INSERT INTO enrolled_nodes
        (node_id,owner_id,token_hash,consent_confirmed,state,enrolled_capabilities_json,capabilities_json,created_at_ms,updated_at_ms)
        VALUES(?,?,?,1,'ENROLLED',?,'[]',?,?)
        ON CONFLICT(node_id) DO UPDATE SET owner_id=excluded.owner_id,token_hash=excluded.token_hash,
          consent_confirmed=1,state='ENROLLED',enrolled_capabilities_json=excluded.enrolled_capabilities_json,
          capabilities_json='[]',agent_version=NULL,browser_runtime_version=NULL,cpu_cores=0,memory_mb=0,
          available_slots=0,cost_per_hour_usd=0,cost_verified=0,encrypted_session_store=0,
          heartbeat_at_ms=NULL,revoked_at_ms=NULL,updated_at_ms=excluded.updated_at_ms`,
        body.node_id, body.owner_id, digest, JSON.stringify([...new Set(body.capabilities)]), now, now);
    });
    for (const socket of this.ctx.getWebSockets?.(`node:${body.node_id}`) || []) {
      try { socket.close(1008, 'node re-enrolled'); } catch {}
    }
    if (oidcOnly) {
      return response(201, {
        ok: true,
        node_id: body.node_id,
        authentication: 'github-actions-oidc',
        token_delivery: 'none',
      });
    }
    return response(201, {
      ok: true,
      node_id: body.node_id,
      enrollment_token: token,
      token_delivery: 'one_time_response_never_persisted_in_plaintext',
    });
  }
  async revoke(body) {
    if (!validId(body.node_id)) return response(422, { ok: false, error: 'NODE_ID_REQUIRED' });
    const now = Date.now();
    this.tx(() => {
      this.exec("UPDATE enrolled_nodes SET state='REVOKED',revoked_at_ms=?,updated_at_ms=? WHERE node_id=?", now, now, body.node_id);
      const active = this.query("SELECT task_id,retry_mode FROM continuity_tasks WHERE status='RUNNING' AND lease_owner=?", body.node_id);
      for (const task of active) {
        const next = task.retry_mode === 'AT_LEAST_ONCE_IDEMPOTENT' ? 'QUEUED' : 'RECONCILIATION_REQUIRED';
        this.exec("UPDATE continuity_tasks SET status=?,lease_owner=NULL,lease_token_hash=NULL,lease_expires_at_ms=NULL,available_at_ms=?,updated_at_ms=? WHERE task_id=? AND status='RUNNING'",
          next, now, now, task.task_id);
        this.event(task.task_id, 'NODE_REVOKED', body.node_id, { next_state: next });
      }
    });
    for (const socket of this.ctx.getWebSockets?.(`node:${body.node_id}`) || []) {
      try { socket.close(1008, 'node revoked'); } catch {}
    }
    return response(200, { ok: true, node_id: body.node_id, state: 'REVOKED' });
  }
  async scheduleWakeOutbox() {
    if (typeof this.env.CONTINUITY_WAKE_QUEUE?.send !== 'function' ||
        typeof this.ctx.storage.setAlarm !== 'function') return false;
    if (!this.one('SELECT event_id FROM continuity_wake_outbox WHERE published_at_ms IS NULL LIMIT 1')) return false;
    try {
      await this.ctx.storage.setAlarm(Date.now() + 1000);
      return true;
    } catch {
      return false;
    }
  }
  async alarm() {
    const queue = this.env.CONTINUITY_WAKE_QUEUE;
    if (typeof queue?.send !== 'function') return;
    const pending = this.query(
      'SELECT event_id,task_id,owner_id FROM continuity_wake_outbox WHERE published_at_ms IS NULL ORDER BY created_at_ms,event_id LIMIT 50'
    );
    for (const event of pending) {
      try {
        await queue.send({ v: 1, event_id: event.event_id, task_id: event.task_id, owner_id: event.owner_id });
        this.tx(() => this.exec(
          'UPDATE continuity_wake_outbox SET published_at_ms=? WHERE event_id=? AND published_at_ms IS NULL',
          Date.now(), event.event_id
        ));
      } catch (error) {
        if (typeof this.ctx.storage.setAlarm === 'function') {
          await this.ctx.storage.setAlarm(Date.now() + 30000);
        }
        throw error;
      }
    }
    if (this.one('SELECT event_id FROM continuity_wake_outbox WHERE published_at_ms IS NULL LIMIT 1') &&
        typeof this.ctx.storage.setAlarm === 'function') {
      await this.ctx.storage.setAlarm(Date.now() + 1000);
    }
  }
  broadcastWake(value) {
    const event = normalizeWakeEvent(value);
    const sockets = this.ctx.getWebSockets?.(`owner:${event.owner_id}`) || [];
    let delivered = 0;
    const payload = JSON.stringify({
      type: 'TASK_AVAILABLE', v: 1, event_id: event.event_id,
      task_id: event.task_id, owner_id: event.owner_id,
      wake_only: true, pull_claim_required: true,
    });
    for (const socket of sockets) {
      try { socket.send(payload); delivered += 1; }
      catch { try { socket.close(1011, 'wake delivery failed'); } catch {} }
    }
    return response(200, { ok: true, event_id: event.event_id, delivered, delivery: 'best_effort_wake_hint' });
  }
  async hermesNodeStatus(body) {
    const rows = this.query(
      `SELECT node_id,owner_id,state,enrolled_capabilities_json,capabilities_json,
              agent_version,heartbeat_at_ms,revoked_at_ms
       FROM enrolled_nodes
       WHERE owner_id=? AND revoked_at_ms IS NULL
       ORDER BY updated_at_ms DESC
       LIMIT 20`,
      body.owner_id,
    );
    return response(200, { ok: true, ...summarizeHermesNodes(rows, body.owner_id) });
  }
  async taskStatus(body) {
    if (!validId(body.task_id) || !validId(body.owner_id)) {
      return response(422, { ok: false, error: 'TASK_ID_OWNER_INVALID' });
    }
    const row = this.one(
      `SELECT task_id,owner_id,workload,status,attempt,max_attempts,result_json,created_at_ms,updated_at_ms
       FROM continuity_tasks WHERE task_id=? AND owner_id=? AND workload='HERMES_TASK'`,
      body.task_id, body.owner_id,
    );
    if (!row) return response(404, { ok: false, error: 'HERMES_TASK_NOT_FOUND' });
    let result = null;
    if (row.result_json) {
      try { result = redactHermesResult(JSON.parse(row.result_json)); }
      catch { result = { unavailable: true, reason: 'RESULT_PARSE_FAILED' }; }
    }
    if (result !== null && JSON.stringify(result).length > 16000) {
      result = { truncated: true, preview: JSON.stringify(result).slice(0, 15000) };
    }
    return response(200, {
      ok: true, task_id: row.task_id, workload: row.workload, state: row.status,
      attempt: row.attempt, max_attempts: row.max_attempts,
      created_at: new Date(row.created_at_ms).toISOString(),
      updated_at: new Date(row.updated_at_ms).toISOString(),
      result,
    });
  }
  async enqueue(body, actor = 'admin') {
    if (!validId(body.task_id) || !validId(body.owner_id) ||
        typeof body.idempotency_key !== 'string' || body.idempotency_key.length < 8 || body.idempotency_key.length > 200 ||
        !WORKLOADS.has(body.workload) || !isRecord(body.payload) ||
        !Number.isInteger(body.units) || body.units < 1 || body.units > 1000000 ||
        !nonNegative(body.estimated_seconds_per_unit) || body.estimated_seconds_per_unit <= 0 ||
        !nonNegative(body.max_cost_usd) || !nonNegative(body.min_cpu_cores ?? 0) ||
        !Number.isInteger(body.min_memory_mb ?? 0) || (body.min_memory_mb ?? 0) < 0) {
      return response(422, { ok: false, error: 'TASK_CONTRACT_INVALID' });
    }
    const required = Array.isArray(body.required_capabilities) ? [...new Set(body.required_capabilities)] : [];
    if (required.length > 32 || required.some(x => typeof x !== 'string' || !/^[a-z0-9][a-z0-9._:-]{0,79}$/.test(x))) {
      return response(422, { ok: false, error: 'REQUIRED_CAPABILITIES_INVALID' });
    }
    if (body.workload === 'HERMES_TASK') {
      const payload = body.payload;
      if (!isRecord(payload) || Object.keys(payload).some(key => !['task', 'context'].includes(key)) ||
          typeof payload.task !== 'string' || !payload.task.trim() || payload.task.length > 4000 ||
          (payload.context !== undefined && (!isRecord(payload.context) || JSON.stringify(payload.context).length > 8000))) {
        return response(422, { ok: false, error: 'HERMES_TASK_PAYLOAD_INVALID' });
      }
    }
    const retry = !['BROWSER_SESSION', 'HERMES_TASK'].includes(body.workload) && body.retry_mode === 'AT_LEAST_ONCE_IDEMPOTENT'
      ? 'AT_LEAST_ONCE_IDEMPOTENT' : 'HUMAN_RECONCILIATION';
    const attempts = body.workload === 'HERMES_TASK' ? 1 :
      (Number.isInteger(body.max_attempts) ? Math.max(1, Math.min(3, body.max_attempts)) : 3);
    const normalized = {
      task_id: body.task_id, owner_id: body.owner_id, idempotency_key: body.idempotency_key,
      payload: body.payload, workload: body.workload, required_capabilities: required,
      min_cpu_cores: body.min_cpu_cores ?? 0, min_memory_mb: body.min_memory_mb ?? 0,
      units: body.units, estimated_seconds_per_unit: body.estimated_seconds_per_unit,
      max_cost_usd: body.max_cost_usd, retry_mode: retry, max_attempts: attempts,
    };
    const payloadHash = await sha256(canonical(normalized));
    const now = Date.now();
    const wakeEventId = randomHex(16);
    let existing;
    this.tx(() => {
      existing = this.one('SELECT * FROM continuity_tasks WHERE idempotency_key=?', body.idempotency_key);
      if (existing) return;
      this.exec(`INSERT INTO continuity_tasks
        (task_id,owner_id,idempotency_key,payload_hash,payload_json,workload,required_capabilities_json,
         min_cpu_cores,min_memory_mb,units,estimated_seconds_per_unit,max_cost_usd,retry_mode,max_attempts,
         attempt,status,available_at_ms,created_at_ms,updated_at_ms)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,'QUEUED',?,?,?)`,
        body.task_id, body.owner_id, body.idempotency_key, payloadHash, JSON.stringify(body.payload),
        body.workload, JSON.stringify(required), normalized.min_cpu_cores, normalized.min_memory_mb,
        body.units, body.estimated_seconds_per_unit, body.max_cost_usd, retry, attempts, now, now, now);
      this.event(body.task_id, 'TASK_ENQUEUED', actor, { workload: body.workload, units: body.units });
      if (typeof this.env.CONTINUITY_WAKE_QUEUE?.send === 'function') {
        this.exec(
          'INSERT INTO continuity_wake_outbox(event_id,task_id,owner_id,created_at_ms,published_at_ms) VALUES(?,?,?,?,NULL)',
          wakeEventId, body.task_id, body.owner_id, now
        );
      }
    });
    await this.scheduleWakeOutbox();
    if (existing) {
      if (existing.payload_hash !== payloadHash) return response(409, { ok: false, error: 'IDEMPOTENCY_KEY_PAYLOAD_MISMATCH' });
      return response(200, { ok: true, task_id: existing.task_id, idempotent: true, state: existing.status });
    }
    return response(201, { ok: true, task_id: body.task_id, state: 'QUEUED', idempotent: false });
  }
  async heartbeat(node, body) {
    const cpu = Number(body.cpu_cores), memory = Number(body.memory_mb), slots = Number(body.available_slots);
    const cost = Number(body.cost_per_hour_usd ?? 0), caps = Array.isArray(body.capabilities) ? [...new Set(body.capabilities)] : [];
    const version = typeof body.agent_version === 'string' ? body.agent_version : '';
    const browserVersion = typeof body.browser_runtime_version === 'string' ? body.browser_runtime_version : null;
    const allowed = JSON.parse(node.enrolled_capabilities_json || '[]');
    if (!Number.isFinite(cpu) || cpu < 0 || cpu > 1024 || !Number.isInteger(memory) || memory < 0 || memory > 1000000000 ||
        !Number.isInteger(slots) || slots < 0 || slots > 1024 || !nonNegative(cost) || body.cost_estimate_verified !== true ||
        !/^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/.test(version) ||
        caps.length > 64 || caps.some(x => typeof x !== 'string' || !/^[a-z0-9][a-z0-9._:-]{0,79}$/.test(x) || !allowed.includes(x)) ||
        (browserVersion !== null && !/^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/.test(browserVersion))) {
      return response(422, { ok: false, error: 'RESOURCE_PROBE_OR_ENROLLED_CAPABILITY_INVALID' });
    }
    const now = Date.now();
    this.tx(() => {
      this.exec(`UPDATE enrolled_nodes SET state='READY',capabilities_json=?,agent_version=?,browser_runtime_version=?,
        cpu_cores=?,memory_mb=?,available_slots=?,cost_per_hour_usd=?,cost_verified=1,
        encrypted_session_store=?,heartbeat_at_ms=?,updated_at_ms=?
        WHERE node_id=? AND revoked_at_ms IS NULL`,
        JSON.stringify(caps), version, browserVersion, cpu, memory, slots, cost,
        body.encrypted_session_store === true ? 1 : 0, now, now, node.node_id);
    });
    return response(200, { ok: true, node_id: node.node_id, state: 'READY', heartbeat_at: new Date(now).toISOString() });
  }
  async claim(node, body) {
    if (body.task_id !== undefined && !validId(body.task_id)) {
      return response(422, { ok: false, error: 'TASK_ID_INVALID' });
    }
    if (body.workload !== undefined && !WORKLOADS.has(body.workload)) {
      return response(422, { ok: false, error: 'WORKLOAD_INVALID' });
    }
    const ttl = Number.isInteger(body.lease_ttl_seconds) ? Math.max(15, Math.min(300, body.lease_ttl_seconds)) : 90;
    const token = randomHex(), tokenHash = await sha256(token), now = Date.now();
    let claimed = null, quarantined = 0;
    this.tx(() => {
      const n = this.one('SELECT * FROM enrolled_nodes WHERE node_id=? AND revoked_at_ms IS NULL AND consent_confirmed=1', node.node_id);
      if (!n || n.state !== 'READY' || !n.heartbeat_at_ms || now - n.heartbeat_at_ms > 45000 || n.cost_verified !== 1) return;
      const active = this.one("SELECT COUNT(*) AS n FROM continuity_tasks WHERE lease_owner=? AND status='RUNNING' AND lease_expires_at_ms>?", node.node_id, now);
      if (Number(active?.n || 0) >= n.available_slots) return;
      const candidates = body.task_id
        ? (body.workload
          ? this.query(`SELECT * FROM continuity_tasks
              WHERE owner_id=? AND task_id=? AND workload=? AND ((status='QUEUED' AND available_at_ms<=?) OR (status='RUNNING' AND lease_expires_at_ms<=?))
              ORDER BY available_at_ms ASC,created_at_ms ASC LIMIT 1`, n.owner_id, body.task_id, body.workload, now, now)
          : this.query(`SELECT * FROM continuity_tasks
              WHERE owner_id=? AND task_id=? AND ((status='QUEUED' AND available_at_ms<=?) OR (status='RUNNING' AND lease_expires_at_ms<=?))
              ORDER BY available_at_ms ASC,created_at_ms ASC LIMIT 1`, n.owner_id, body.task_id, now, now))
        : (body.workload
          ? this.query(`SELECT * FROM continuity_tasks
              WHERE owner_id=? AND workload=? AND ((status='QUEUED' AND available_at_ms<=?) OR (status='RUNNING' AND lease_expires_at_ms<=?))
              ORDER BY available_at_ms ASC,created_at_ms ASC LIMIT 100`, n.owner_id, body.workload, now, now)
          : this.query(`SELECT * FROM continuity_tasks
              WHERE owner_id=? AND ((status='QUEUED' AND available_at_ms<=?) OR (status='RUNNING' AND lease_expires_at_ms<=?))
              ORDER BY available_at_ms ASC,created_at_ms ASC LIMIT 100`, n.owner_id, now, now));
      for (const candidate of candidates) {
        if (candidate.status === 'RUNNING' && candidate.retry_mode !== 'AT_LEAST_ONCE_IDEMPOTENT') {
          this.exec("UPDATE continuity_tasks SET status='RECONCILIATION_REQUIRED',lease_owner=NULL,lease_token_hash=NULL,lease_expires_at_ms=NULL,updated_at_ms=? WHERE task_id=? AND status='RUNNING'",
            now, candidate.task_id);
          this.event(candidate.task_id, 'LEASE_EXPIRED_RECONCILIATION_REQUIRED', node.node_id, {});
          quarantined += 1;
          continue;
        }
        if (candidate.attempt >= candidate.max_attempts) {
          this.exec("UPDATE continuity_tasks SET status='FAILED',lease_owner=NULL,lease_token_hash=NULL,lease_expires_at_ms=NULL,updated_at_ms=? WHERE task_id=?",
            now, candidate.task_id);
          this.event(candidate.task_id, 'ATTEMPT_LIMIT_REACHED', node.node_id, {});
          continue;
        }
        const required = requiredCapabilities({
          workload: candidate.workload,
          required_capabilities: JSON.parse(candidate.required_capabilities_json || '[]'),
        });
        const actual = JSON.parse(n.capabilities_json || '[]');
        if (!required.every(cap => actual.includes(cap))) continue;
        if (n.cpu_cores < candidate.min_cpu_cores || n.memory_mb < candidate.min_memory_mb) continue;
        if (candidate.workload === 'BROWSER_SESSION' && (n.encrypted_session_store !== 1 || !n.browser_runtime_version)) continue;
        const cost = n.cost_per_hour_usd * candidate.units * candidate.estimated_seconds_per_unit / 3600;
        if (cost > candidate.max_cost_usd) continue;
        const expires = now + ttl * 1000;
        const result = this.one(`UPDATE continuity_tasks SET status='RUNNING',attempt=attempt+1,lease_owner=?,
          lease_token_hash=?,lease_expires_at_ms=?,updated_at_ms=? WHERE task_id=? AND status=? RETURNING *`,
          node.node_id, tokenHash, expires, now, candidate.task_id, candidate.status);
        if (!result) continue;
        this.event(candidate.task_id, candidate.status === 'RUNNING' ? 'LEASE_RECLAIMED' : 'TASK_CLAIMED',
          node.node_id, { attempt: result.attempt, lease_expires_at_ms: expires });
        claimed = result;
        break;
      }
    });
    if (!claimed) return response(200, { ok: true, task: null, reason: quarantined ? 'RECONCILIATION_REQUIRED' : 'NO_ELIGIBLE_TASK' });
    return response(200, { ok: true, task: {
      task_id: claimed.task_id, owner_id: claimed.owner_id,
      workload: claimed.workload, payload: JSON.parse(claimed.payload_json),
      checkpoint: claimed.checkpoint_json ? JSON.parse(claimed.checkpoint_json) : null,
      attempt: claimed.attempt, lease_expires_at: new Date(claimed.lease_expires_at_ms).toISOString(), lease_token: token,
    } });
  }
  async validateLease(node, body) {
    if (!validId(body.task_id) || typeof body.lease_token !== 'string' || body.lease_token.length !== 64) return null;
    const digest = await sha256(body.lease_token);
    return this.one(`SELECT t.* FROM continuity_tasks t JOIN enrolled_nodes n ON n.node_id=t.lease_owner
      WHERE t.task_id=? AND t.status='RUNNING' AND t.lease_owner=? AND t.lease_token_hash=?
      AND t.lease_expires_at_ms>? AND n.revoked_at_ms IS NULL AND n.consent_confirmed=1 AND n.state='READY'`,
      body.task_id, node.node_id, digest, Date.now());
  }
  async renew(node, body) {
    const task = await this.validateLease(node, body);
    if (!task) return response(409, { ok: false, error: 'LEASE_INVALID_OR_EXPIRED' });
    const ttl = Number.isInteger(body.lease_ttl_seconds) ? Math.max(15, Math.min(300, body.lease_ttl_seconds)) : 90;
    const now = Date.now(), expires = now + ttl * 1000;
    let updated;
    this.tx(() => {
      updated = this.one(`UPDATE continuity_tasks SET lease_expires_at_ms=?,updated_at_ms=?
        WHERE task_id=? AND status='RUNNING' AND lease_owner=? AND lease_token_hash=? AND lease_expires_at_ms>? RETURNING task_id`,
        expires, now, task.task_id, node.node_id, task.lease_token_hash, now);
      if (updated) this.event(task.task_id, 'LEASE_RENEWED', node.node_id, { lease_expires_at_ms: expires });
    });
    return updated ? response(200, { ok: true, lease_expires_at: new Date(expires).toISOString() }) :
      response(409, { ok: false, error: 'LEASE_INVALID_OR_EXPIRED' });
  }
  async checkpoint(node, body) {
    const task = await this.validateLease(node, body);
    if (!task) return response(409, { ok: false, error: 'LEASE_INVALID_OR_EXPIRED' });
    if (!isRecord(body.checkpoint) || JSON.stringify(body.checkpoint).length > 32768) return response(422, { ok: false, error: 'CHECKPOINT_INVALID' });
    const validation = await validateBrowserCheckpoint(task, body.checkpoint);
    if (!validation.ok) return response(422, { ok: false, error: validation.code });
    const checkpoint = validation.checkpoint;
    const previous = task.checkpoint_json ? JSON.parse(task.checkpoint_json) : null;
    if (previous?.action) {
      const before = previous.action, after = checkpoint.action;
      if (!after || before.actionId !== after.actionId ||
          before.idempotencyKey !== after.idempotencyKey || before.operation !== after.operation) {
        return response(409, { ok: false, error: 'ACTION_CHECKPOINT_IDENTITY_CHANGED' });
      }
      if (before.status !== 'running' &&
          (after.status !== before.status || canonical(after.result ?? null) !== canonical(before.result ?? null))) {
        return response(409, { ok: false, error: 'ACTION_CHECKPOINT_REGRESSION' });
      }
    }
    if (previous?.actions) {
      const before = previous.actions, after = checkpoint.actions;
      if (!Array.isArray(after) || before.length !== after.length ||
          before.some((action, index) => action.actionId !== after[index]?.actionId ||
            action.idempotencyKey !== after[index]?.idempotencyKey ||
            action.operation !== after[index]?.operation)) {
        return response(409, { ok: false, error: 'ACTION_PLAN_IDENTITY_CHANGED' });
      }
      if (checkpoint.action_cursor < (previous.action_cursor || 0)) {
        return response(409, { ok: false, error: 'ACTION_PLAN_CURSOR_REGRESSION' });
      }
      for (let index = 0; index < before.length; index += 1) {
        const prior = before[index], next = after[index];
        if (prior.status !== 'running' &&
            (next.status !== prior.status || canonical(next.result ?? null) !== canonical(prior.result ?? null))) {
          return response(409, { ok: false, error: 'ACTION_PLAN_STEP_REGRESSION' });
        }
        if (index < (previous.action_cursor || 0) && next.status !== 'succeeded') {
          return response(409, { ok: false, error: 'ACTION_PLAN_CURSOR_REGRESSION' });
        }
      }
    }
    const now = Date.now();
    let saved;
    this.tx(() => {
      saved = this.one(`UPDATE continuity_tasks SET checkpoint_json=?,updated_at_ms=? WHERE task_id=? AND status='RUNNING'
        AND lease_owner=? AND lease_token_hash=? AND lease_expires_at_ms>? RETURNING task_id`,
        JSON.stringify(checkpoint), now, task.task_id, node.node_id, task.lease_token_hash, now);
      if (saved) this.event(task.task_id, 'CHECKPOINT_SAVED', node.node_id, { checkpoint_keys: Object.keys(checkpoint).slice(0, 32) });
    });
    return saved ? response(200, { ok: true, task_id: task.task_id, checkpoint_saved: true }) :
      response(409, { ok: false, error: 'LEASE_INVALID_OR_EXPIRED' });
  }
  async complete(node, body) {
    const task = await this.validateLease(node, body);
    if (!task) return response(409, { ok: false, error: 'LEASE_INVALID_OR_EXPIRED' });
    if (body.result !== undefined && (!isRecord(body.result) || JSON.stringify(body.result).length > 32768)) return response(422, { ok: false, error: 'RESULT_INVALID' });
    const now = Date.now();
    let updated;
    this.tx(() => {
      updated = this.one(`UPDATE continuity_tasks SET status='COMPLETED',result_json=?,lease_owner=NULL,lease_token_hash=NULL,
        lease_expires_at_ms=NULL,updated_at_ms=? WHERE task_id=? AND status='RUNNING' AND lease_owner=?
        AND lease_token_hash=? AND lease_expires_at_ms>? RETURNING task_id`,
        JSON.stringify(body.result ?? {}), now, task.task_id, node.node_id, task.lease_token_hash, now);
      if (updated) this.event(task.task_id, 'TASK_COMPLETED', node.node_id, {});
    });
    return updated ? response(200, { ok: true, task_id: task.task_id, state: 'COMPLETED' }) :
      response(409, { ok: false, error: 'LEASE_INVALID_OR_EXPIRED' });
  }
  async fail(node, body) {
    const task = await this.validateLease(node, body);
    if (!task) return response(409, { ok: false, error: 'LEASE_INVALID_OR_EXPIRED' });
    const retryable = body.retryable === true && task.retry_mode === 'AT_LEAST_ONCE_IDEMPOTENT' && task.attempt < task.max_attempts;
    const state = retryable ? 'QUEUED' : (task.retry_mode === 'AT_LEAST_ONCE_IDEMPOTENT' ? 'FAILED' : 'RECONCILIATION_REQUIRED');
    const now = Date.now();
    let updated;
    this.tx(() => {
      updated = this.one(`UPDATE continuity_tasks SET status=?,available_at_ms=?,lease_owner=NULL,lease_token_hash=NULL,
        lease_expires_at_ms=NULL,updated_at_ms=? WHERE task_id=? AND status='RUNNING' AND lease_owner=?
        AND lease_token_hash=? AND lease_expires_at_ms>? RETURNING task_id`,
        state, now, now, task.task_id, node.node_id, task.lease_token_hash, now);
      if (updated) this.event(task.task_id, state, node.node_id, { reason: String(body.reason || 'unspecified').slice(0, 200) });
    });
    return updated ? response(200, { ok: true, task_id: task.task_id, state }) :
      response(409, { ok: false, error: 'LEASE_INVALID_OR_EXPIRED' });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/v1/browser/ui/')) {
      const origin = request.headers.get('origin') || '';
      if (!BROWSER_UI_ALLOWED_ORIGINS.has(origin)) {
        return response(403, { ok: false, error: 'BROWSER_UI_ORIGIN_NOT_ALLOWED' });
      }
      const headers = new Headers({
        'access-control-allow-origin': origin,
        'access-control-allow-methods': 'POST,OPTIONS',
        'access-control-allow-headers': 'content-type',
        'access-control-max-age': '600',
        'cache-control': 'no-store',
        'vary': 'Origin',
      });
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
      if (request.method !== 'POST') return new Response(JSON.stringify({ ok: false, error: 'METHOD_NOT_ALLOWED' }), {
        status: 405, headers: new Headers([...headers, ['content-type', 'application/json; charset=utf-8']]),
      });
      if (!env.CONTINUITY_LEDGER) return new Response(JSON.stringify({ ok: false, error: 'LEDGER_BINDING_MISSING' }), {
        status: 503, headers: new Headers([...headers, ['content-type', 'application/json; charset=utf-8']]),
      });
      const id = env.CONTINUITY_LEDGER.idFromName('midad-global-continuity-ledger-v1');
      const upstream = await env.CONTINUITY_LEDGER.get(id).fetch(request);
      const responseHeaders = new Headers(upstream.headers);
      for (const [key, value] of headers) responseHeaders.set(key, value);
      return new Response(upstream.body, {
        status: upstream.status, statusText: upstream.statusText, headers: responseHeaders,
      });
    }
    if (!env.CONTINUITY_LEDGER) return response(503, { ok: false, error: 'LEDGER_BINDING_MISSING' });
    const id = env.CONTINUITY_LEDGER.idFromName('midad-global-continuity-ledger-v1');
    return env.CONTINUITY_LEDGER.get(id).fetch(request);
  },
  async queue(batch, env) {
    if (!env.CONTINUITY_LEDGER || typeof env.MIDAD_WAKE_INTERNAL_KEY !== 'string' ||
        env.MIDAD_WAKE_INTERNAL_KEY.length < 32) {
      for (const message of batch.messages || []) { try { message.retry(); } catch {} }
      return { delivered: 0, retried: (batch.messages || []).length, pull_fallback: 0 };
    }
    let delivered = 0, retried = 0, pullFallback = 0;
    for (const message of batch.messages || []) {
      try {
        const event = normalizeWakeEvent(message.body);
        const id = env.CONTINUITY_LEDGER.idFromName('midad-global-continuity-ledger-v1');
        const stub = env.CONTINUITY_LEDGER.get(id);
        const result = await stub.fetch(new Request('https://ledger.internal/internal/wake', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-midad-wake-key': env.MIDAD_WAKE_INTERNAL_KEY },
          body: JSON.stringify(event),
        }));
        if (!result.ok) throw new Error('WAKE_DISPATCH_REJECTED');
        const wakeResult = await result.json();
        if (wakeResult.runner_dispatchable === true) {
          const dispatch = await dispatchGitHubWorkflow(event, env);
          if (dispatch.dispatched !== true) {
            if (dispatch.reason === 'GITHUB_APP_NOT_CONFIGURED') {
              // The authenticated wake has already reached the ledger/WebSocket.
              // Let the enrolled scheduled pull runner provide the free fallback.
              pullFallback += 1;
            } else {
              throw new Error(dispatch.reason || 'GITHUB_ACTIONS_DISPATCH_NOT_CONFIRMED');
            }
          }
        }
        message.ack();
        delivered += 1;
      } catch {
        try { message.retry(); } catch {}
        retried += 1;
      }
    }
    return { delivered, retried, pull_fallback: pullFallback };
  },
};
