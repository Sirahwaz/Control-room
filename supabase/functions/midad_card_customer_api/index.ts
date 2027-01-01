import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { normalizeActivityLimit, sanitizeCustomerSnapshot } from "./domain.mjs";

// Deploy with verify_jwt=true. The handler also validates the bearer token with Auth.
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
let SERVICE_KEY = "";
try {
  const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
  SERVICE_KEY = typeof keys.default === "string" ? keys.default : "";
} catch {
  SERVICE_KEY = "";
}
SERVICE_KEY ||= Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const configuredOrigins = (Deno.env.get("MIDAD_CARD_ALLOWED_ORIGINS") || "https://sirahwaz.github.io")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const ALLOWED_ORIGINS = new Set(configuredOrigins);

const db = SUPABASE_URL && SERVICE_KEY
  ? createClient(SUPABASE_URL, SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

const makeHeaders = (origin: string | null): Record<string, string> => {
  const headers: Record<string, string> = {
    "access-control-allow-methods": "GET, OPTIONS",
    "access-control-allow-headers": "authorization, apikey, content-type",
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store, max-age=0",
    "pragma": "no-cache",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "vary": "Origin",
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["access-control-allow-origin"] = origin;
  }
  return headers;
};

const reply = (body: unknown, status: number = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), { status, headers: makeHeaders(origin) });

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return reply({ ok: false, error: "origin_not_allowed" }, 403);
  }

  if (req.method === "OPTIONS") {
    if (!origin || !ALLOWED_ORIGINS.has(origin)) {
      return reply({ ok: false, error: "origin_not_allowed" }, 403);
    }
    return new Response(null, { status: 204, headers: makeHeaders(origin) });
  }

  if (req.method !== "GET") {
    return reply({ ok: false, error: "method_not_allowed" }, 405, origin);
  }

  if (!db) {
    return reply({ ok: false, error: "service_unavailable" }, 503, origin);
  }

  const authorization = req.headers.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return reply({ ok: false, error: "unauthorized" }, 401, origin);
  }

  // Auth.getUser validates the presented token against Supabase Auth.
  // Never accept owner_user_id or account IDs from browser-supplied parameters.
  const { data: userData, error: userError } = await db.auth.getUser(match[1]);
  const user = userData?.user;
  if (userError || !user?.id) {
    return reply({ ok: false, error: "unauthorized" }, 401, origin);
  }

  const url = new URL(req.url);
  const limit = normalizeActivityLimit(url.searchParams.get("limit"));
  const { data, error } = await db.rpc("midad_card_customer_snapshot", {
    p_owner_user_id: user.id,
    p_activity_limit: limit,
  });

  if (error || !data) {
    return reply({ ok: false, error: "customer_snapshot_unavailable" }, 503, origin);
  }

  try {
    const snapshot = sanitizeCustomerSnapshot(data);
    return reply({
      ok: true,
      read_only: true,
      activity_limit: limit,
      ...snapshot,
    }, 200, origin);
  } catch {
    return reply({ ok: false, error: "customer_snapshot_invalid" }, 503, origin);
  }
});
