import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ALLOWED_ORIGIN = "https://sirahwaz.github.io";
const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const headers = {
  "access-control-allow-origin": ALLOWED_ORIGIN,
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "content-type": "application/json",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "vary": "Origin",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

const str = (v: unknown) => typeof v === "string" ? v.trim() : "";
const validHttpsUrl = (value: string) => {
  if (value.length < 12 || value.length > 2048) return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !!u.hostname && !u.username && !u.password;
  } catch { return false; }
};

Deno.serve(async (req: Request) => {
  if (req.headers.get("origin") !== ALLOWED_ORIGIN)
    return reply({ ok: false, error: "origin_not_allowed" }, 403);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply({ ok: false, error: "method_not_allowed" }, 405);
  if (!SUPABASE_URL || !SERVICE_KEY) return reply({ ok: false, error: "service_unavailable" }, 503);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ ok: false, error: "invalid_request" }, 400); }

  const token = str(body.status_token);
  const checkoutUrl = str(body.checkout_url);
  const issue = str(body.issue_summary);
  const outcome = str(body.expected_outcome);
  const stack = str(body.technology_stack);
  const evidence = str(body.sanitized_evidence);

  if (!/^[a-f0-9]{64}$/.test(token) || !validHttpsUrl(checkoutUrl) ||
      issue.length < 20 || issue.length > 4000 ||
      outcome.length < 10 || outcome.length > 2000 ||
      stack.length > 500 || evidence.length > 8000) {
    return reply({ ok: false, error: "invalid_request" }, 400);
  }
  // Evidence must be sanitized by the customer. This endpoint never fetches URLs or opens attachments.
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const tokenHash = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");

  const { data, error } = await db.rpc("midad_submit_fulfillment_intake", {
    p_status_token_hash: tokenHash,
    p_checkout_url: checkoutUrl,
    p_issue_summary: issue,
    p_expected_outcome: outcome,
    p_technology_stack: stack || null,
    p_sanitized_evidence: evidence || null,
  });
  if (error) return reply({ ok: false, error: "submission_unavailable" }, 503);
  if (!data?.ok) {
    const locked = data?.error === "submission_locked";
    return reply({ ok: false, error: locked ? "submission_locked" : "not_eligible" }, locked ? 409 : 404);
  }
  return reply({ ok: true, state: data.state, submission_reference: data.submission_id }, 200);
});
