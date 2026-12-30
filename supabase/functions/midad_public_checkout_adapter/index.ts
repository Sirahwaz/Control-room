import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const db = createClient(URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ALLOWED_ORIGIN = "https://sirahwaz.github.io";
const WALLET = "0xdf20c8058E03aB1c6A79968B6f72bc25EA067345";
const TOKEN = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const PRODUCT = "single-path-checkout-diagnostic-v1";
const AMOUNT = "5.00";
const BASE_URL = URL + "/functions/v1/midad_payment_intents";

function headers(origin: string) {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "vary": "Origin",
    "content-type": "application/json",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  };
}
function json(body: unknown, status = 200, origin = ALLOWED_ORIGIN) {
  return new Response(JSON.stringify(body), { status, headers: headers(origin) });
}
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
async function sha256(value: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}
async function stableToken(orderKey: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(SERVICE_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("midad-checkout-v1:" + orderKey))));
}
function validEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
async function invoiceResponse(reference: string, origin: string) {
  const token = await stableToken(reference);
  return json({ ok: true, reused: true, checkout_url: BASE_URL + "?token=" + token, expires_at: null }, 200, origin);
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (origin !== ALLOWED_ORIGIN) return new Response("Forbidden origin", { status: 403, headers: { "cache-control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405, origin);
  if (!URL || !SERVICE_KEY) return json({ ok: false, error: "service_unavailable" }, 503, origin);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ ok: false, error: "invalid_json" }, 400, origin); }
  if (body.product_id !== "payment-path-mini-v1") return json({ ok: false, error: "product_not_enabled" }, 400, origin);
  if (!validEmail(body.customer_email)) return json({ ok: false, error: "invalid_customer_email" }, 400, origin);
  const orderKey = typeof body.order_key === "string" ? body.order_key.trim() : "";
  if (!/^[A-Za-z0-9._:-]{8,120}$/.test(orderKey)) return json({ ok: false, error: "invalid_order_key" }, 400, origin);

  const { data: existing, error: existingError } = await db.from("midad_payment_intents")
    .select("id,status,expires_at").eq("external_reference", orderKey).maybeSingle();
  if (existingError) return json({ ok: false, error: "idempotency_check_failed" }, 500, origin);
  if (existing) {
    if (existing.status !== "PENDING" || new Date(existing.expires_at).getTime() <= Date.now())
      return json({ ok: false, error: "existing_invoice_not_reusable", invoice_status: existing.status }, 409, origin);
    return invoiceResponse(orderKey, origin);
  }

  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const clientHash = await sha256(ip + ":" + URL);
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error: rateError } = await db.from("midad_payment_intents")
    .select("id", { count: "exact", head: true })
    .filter("metadata->>checkout_client_hash", "eq", clientHash)
    .gte("created_at", since);
  if (rateError) return json({ ok: false, error: "rate_limit_check_failed" }, 503, origin);
  if ((count || 0) >= 6) return json({ ok: false, error: "checkout_rate_limited" }, 429, origin);

  const { data: route, error: routeError } = await db.from("midad_revenue_routes")
    .select("id,wallet_id,metadata,active,asset,network,route_kind")
    .eq("asset", "USDC").eq("network", "base").eq("route_kind", "receive").eq("active", true).limit(1).maybeSingle();
  if (routeError || !route) return json({ ok: false, error: "receiving_route_unavailable" }, 503, origin);
  const { data: wallet, error: walletError } = await db.from("midad_wallets")
    .select("address,active,watch_only").eq("id", route.wallet_id).eq("active", true).maybeSingle();
  if (walletError || !wallet || wallet.address.toLowerCase() !== WALLET.toLowerCase() || wallet.watch_only !== true)
    return json({ ok: false, error: "receiving_wallet_mismatch" }, 503, origin);
  const meta = route.metadata || {};
  if (String(meta.token_contract || "").toLowerCase() !== TOKEN.toLowerCase() || Number(meta.chain_id) !== 8453)
    return json({ ok: false, error: "token_route_mismatch" }, 503, origin);

  const rawToken = await stableToken(orderKey);
  const tokenHash = await sha256(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const customerName = typeof body.customer_name === "string" ? body.customer_name.trim().slice(0, 120) : "";
  const requirements = typeof body.requirements === "string" ? body.requirements.trim().slice(0, 5000) : "";
  const { error: insertError } = await db.from("midad_payment_intents").insert({
    external_reference: orderKey,
    expected_amount: AMOUNT,
    asset: "USDC",
    network: "base",
    recipient_address: WALLET,
    status: "PENDING",
    expires_at: expiresAt,
    public_token_hash: tokenHash,
    metadata: {
      chain_id: 8453,
      token_contract: TOKEN,
      decimals: 6,
      confirmations_required: 3,
      product_code: PRODUCT,
      storefront_product_id: "payment-path-mini-v1",
      customer_email: body.customer_email,
      customer_name: customerName || null,
      customer_requirements: requirements || null,
      checkout_client_hash: clientHash,
      created_by: "midad_public_checkout_adapter_v1"
    }
  });
  if (insertError) {
    // A concurrent retry may have won the unique external_reference race.
    const { data: winner } = await db.from("midad_payment_intents")
      .select("id,status,expires_at").eq("external_reference", orderKey).maybeSingle();
    if (winner?.status === "PENDING" && new Date(winner.expires_at).getTime() > Date.now())
      return invoiceResponse(orderKey, origin);
    return json({ ok: false, error: "invoice_creation_failed" }, 500, origin);
  }
  return json({ ok: true, reused: false, checkout_url: BASE_URL + "?token=" + rawToken, expires_at: expiresAt }, 201, origin);
});
