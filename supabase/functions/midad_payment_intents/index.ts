import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const WALLET = "0xdf20c8058E03aB1c6A79968B6f72bc25EA067345";
const TOKEN = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const BASE_URL = SUPABASE_URL + "/functions/v1/midad_payment_intents";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, x-midad-issuer-key",
  "content-type": "application/json",
  "cache-control": "no-store",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: CORS });
const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
};
const randomToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
};
const PRODUCTS: Record<string, { amount: string; title: string; description: string }> = {
  "single-path-checkout-diagnostic-v1": {
    amount: "5.00",
    title: "Single-Path Checkout Diagnostic",
    description: "Review of one checkout, payment, webhook, and reconciliation path. Includes written findings and a repeatable retest checklist. No account access or handling of customer funds."
  }
};
const resolveProduct = (code: unknown, amount: string) => {
  if (code === undefined) return null;
  if (typeof code !== "string" || !Object.prototype.hasOwnProperty.call(PRODUCTS, code))
    return { error: "unknown_product" as const };
  const product = PRODUCTS[code];
  if (Number(amount) !== Number(product.amount))
    return { error: "fixed_product_price_required" as const };
  return { code, ...product };
};
const checkoutHtml = (token: string) => new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>MIDAD Secure Checkout</title>
<style>
:root{color-scheme:dark;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;background:#0b1020;color:#f5f7ff}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:22px;background:radial-gradient(ellipse at 50% 0%,#1d2b4d 0,transparent 58%),#0b1020}
main{width:min(100%,520px);border:1px solid #293650;background:#111a2e;border-radius:22px;padding:26px;box-shadow:0 24px 80px #0006}
.brand{font-size:13px;letter-spacing:.18em;color:#25d0ab;font-weight:800}.tag{color:#aab7d0;font-size:13px;margin-top:8px}
h1{font-size:27px;margin:12px 0 6px}.amount{font-size:36px;font-weight:800;margin:22px 0 4px;letter-spacing:-.04em}.muted{color:#aab7d0;font-size:13px}
.panel{border:1px solid #2b3a56;border-radius:14px;padding:15px;margin-top:16px;overflow-wrap:anywhere}
.k{font-size:11px;color:#8fa1bf;text-transform:uppercase;letter-spacing:.12em;margin-bottom:8px}
.value{font-size:14px;line-height:1.55;word-break:break-all}
button{border:0;border-radius:10px;padding:11px 14px;background:#25d0ab;color:#071b1a;font-weight:800;margin-top:10px;cursor:pointer}
.status{margin-top:18px;padding:13px;border-radius:12px;background:#1a2942;color:#dce7ff;font-size:14px}
.steps{padding-left:19px;color:#b9c6dc;font-size:13px;line-height:1.7}
footer{margin-top:20px;color:#7f90ad;font-size:11px;line-height:1.6}
</style></head><body><main>
<div class="brand">MIDAD · SECURE CHECKOUT</div><div class="tag">On-chain payment verification · Base network</div>
<h1>Complete your payment</h1><div class="muted" id="product-description"></div><div class="amount" id="amount">Loading…</div><div class="muted">USDC · Base (Chain ID 8453)</div>
<div class="panel"><div class="k">Recipient address</div><div class="value" id="wallet">${WALLET}</div><button onclick="copyText('${WALLET}')">Copy address</button></div>
<div class="panel"><div class="k">Official USDC token contract</div><div class="value">${TOKEN}</div></div>
<ol class="steps"><li>Switch your wallet network to Base.</li><li>Send the exact USDC amount shown above.</li><li>Do not send USDC on another network or another token.</li><li>Wait for independent on-chain verification and finality.</li></ol>
<div class="status" id="status">Checking invoice status…</div><div class="panel" id="intake" hidden>
<div class="k">Paid order · Customer intake</div>
<p class="muted">Complete this brief so the diagnostic can enter manual review. Do not submit passwords, private keys, API keys, card data, or recovery phrases.</p>
<form id="intake-form">
<label>Checkout URL (HTTPS)<br><input name="checkout_url" type="url" required maxlength="2048" placeholder="https://…" style="width:100%;padding:10px;margin:6px 0 12px;border-radius:8px"></label>
<label>Describe the issue (20–4000 characters)<br><textarea name="issue_summary" required minlength="20" maxlength="4000" rows="4" style="width:100%;padding:10px;margin:6px 0 12px;border-radius:8px"></textarea></label>
<label>Expected outcome (10–2000 characters)<br><textarea name="expected_outcome" required minlength="10" maxlength="2000" rows="3" style="width:100%;padding:10px;margin:6px 0 12px;border-radius:8px"></textarea></label>
<label>Technology stack (optional)<br><input name="technology_stack" maxlength="500" style="width:100%;padding:10px;margin:6px 0 12px;border-radius:8px"></label>
<label>Sanitized logs/evidence (optional; max 8000 characters)<br><textarea name="sanitized_evidence" maxlength="8000" rows="4" style="width:100%;padding:10px;margin:6px 0 12px;border-radius:8px"></textarea></label>
<button type="submit">Submit for review</button>
</form><div class="muted" id="intake-result" aria-live="polite"></div></div>
<footer>Never share your wallet recovery phrase or private keys. MIDAD will never ask for them. A transaction screenshot is not proof of settlement; status changes only after on-chain verification.</footer>
</main><script>
const token="${token}";
async function copyText(v){try{await navigator.clipboard.writeText(v)}catch(e){}}
async function refresh(){try{const r=await fetch(location.pathname,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"status",status_token:token})});const j=await r.json();if(!j.ok){document.getElementById("status").textContent="Invoice unavailable or expired.";return}
const x=j.invoice;document.getElementById("amount").textContent=Number(x.expected_amount).toFixed(2)+" USDC";
if(x.metadata?.product_code==="single-path-checkout-diagnostic-v1"){
document.querySelector("h1").textContent="Single-Path Checkout Diagnostic";
document.getElementById("product-description").textContent="One-path technical review · Written findings · Repeatable retest checklist. No account access or handling of funds.";
}
const s=document.getElementById("status");s.textContent="Payment status: "+x.status+(x.paid_at?" · Verified at "+new Date(x.paid_at).toLocaleString():"");
if(x.status==="PENDING")setTimeout(refresh,12000);
if(x.status==="PAID" && x.metadata?.product_code==="single-path-checkout-diagnostic-v1"){
document.getElementById("intake").hidden=false;
}
}catch(e){document.getElementById("status").textContent="Status check temporarily unavailable. Refresh this page to retry.";}}
refresh();
document.getElementById("intake-form").addEventListener("submit",async(e)=>{
e.preventDefault();const form=e.currentTarget;const result=document.getElementById("intake-result");
const payload=Object.fromEntries(new FormData(form).entries());payload.status_token=token;
result.textContent="Submitting…";
try{const r=await fetch("https://btkxsrqjgriaafzsacei.supabase.co/functions/v1/midad_customer_intake",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
const j=await r.json();if(!r.ok||!j.ok){result.textContent=j.error==="submission_locked"?"This intake has already been locked.":"Could not submit. Verify the paid invoice and your fields, then retry.";return;}
result.textContent="Submitted. Reference: "+j.submission_reference+" · Status: READY FOR REVIEW";form.querySelector("button").disabled=true;
}catch(err){result.textContent="Submission temporarily unavailable. Retry later."}
});
</script></body></html>`, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self' https://btkxsrqjgriaafzsacei.supabase.co; base-uri 'none'; frame-ancestors 'none'" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (!SUPABASE_URL || !SERVICE_KEY) return reply({ ok: false, error: "service_unavailable" }, 503);

  if (req.method === "GET") {
    const raw = new URLSearchParams(new URL(req.url).search).get("token") || "";
    if (!/^[a-f0-9]{64}$/.test(raw)) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
    const hash = await sha256(raw);
    const { data, error } = await db.from("midad_payment_intents").select("id").eq("public_token_hash", hash).maybeSingle();
    if (error || !data) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
    return checkoutHtml(raw);
  }

  if (req.method !== "POST") return reply({ ok: false, error: "method_not_allowed" }, 405);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ ok: false, error: "invalid_json" }, 400); }

  if (body.action === "status") {
    const raw = typeof body.status_token === "string" ? body.status_token : "";
    if (!/^[a-f0-9]{64}$/.test(raw)) return reply({ ok: false, error: "invalid_status_token" }, 400);
    const hash = await sha256(raw);
    const { data, error } = await db.from("midad_payment_intents")
      .select("expected_amount,asset,network,recipient_address,status,expires_at,paid_at,created_at,metadata")
      .eq("public_token_hash", hash).maybeSingle();
    if (error) return reply({ ok: false, error: "lookup_failed" }, 500);
    if (!data) return reply({ ok: false, error: "invoice_not_found" }, 404);
    return reply({ ok: true, invoice: data });
  }

  if (body.action !== "create") return reply({ ok: false, error: "unsupported_action" }, 400);
  const key = req.headers.get("x-midad-issuer-key") || "";
  if (!key) return reply({ ok: false, error: "unauthorized" }, 401);
  const { data: authorized, error: authError } = await db.rpc("midad_authorize_payment_issuer", { p_key: key });
  if (authError || authorized !== true) return reply({ ok: false, error: "unauthorized" }, 401);

  const reference = typeof body.external_reference === "string" ? body.external_reference.trim() : "";
  const amount = typeof body.amount === "string" || typeof body.amount === "number" ? String(body.amount).trim() : "";
  const rawProductCode = body.product_code;
  const productCode = rawProductCode === undefined ? undefined : (typeof rawProductCode === "string" ? rawProductCode.trim() : rawProductCode);
  const product = resolveProduct(productCode, amount);
  if (product && "error" in product) return reply({ ok: false, error: product.error }, 400);
  if (reference.length < 4 || reference.length > 120 || !/^[A-Za-z0-9._:-]+$/.test(reference))
    return reply({ ok: false, error: "invalid_external_reference" }, 400);
  if (!/^(?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,6})?$/.test(amount) || Number(amount) <= 0)
    return reply({ ok: false, error: "invalid_usdc_amount" }, 400);
  const expiryMinutes = Number(body.expiry_minutes ?? 1440);
  if (!Number.isInteger(expiryMinutes) || expiryMinutes < 15 || expiryMinutes > 10080)
    return reply({ ok: false, error: "expiry_minutes_out_of_range" }, 400);

  const { data: existing, error: existingError } = await db.from("midad_payment_intents")
    .select("id,status,expected_amount,asset,network,recipient_address,expires_at")
    .eq("external_reference", reference).maybeSingle();
  if (existingError) return reply({ ok: false, error: "idempotency_check_failed" }, 500);
  if (existing) return reply({ ok: false, error: "external_reference_already_used", invoice: existing }, 409);

  const { data: route, error: routeError } = await db.from("midad_revenue_routes")
    .select("id,wallet_id,metadata,active,asset,network,route_kind")
    .eq("asset", "USDC").eq("network", "base").eq("route_kind", "receive").eq("active", true).limit(1).maybeSingle();
  if (routeError || !route) return reply({ ok: false, error: "receiving_route_unavailable" }, 503);
  const { data: wallet, error: walletError } = await db.from("midad_wallets")
    .select("address,active,watch_only").eq("id", route.wallet_id).eq("active", true).maybeSingle();
  if (walletError || !wallet || wallet.address.toLowerCase() !== WALLET.toLowerCase() || wallet.watch_only !== true)
    return reply({ ok: false, error: "receiving_wallet_mismatch" }, 503);
  const routeMeta = route.metadata || {};
  if (String(routeMeta.token_contract || "").toLowerCase() !== TOKEN.toLowerCase() || Number(routeMeta.chain_id) !== 8453)
    return reply({ ok: false, error: "token_route_mismatch" }, 503);

  const rawToken = randomToken();
  const tokenHash = await sha256(rawToken);
  const expiresAt = new Date(Date.now() + expiryMinutes * 60_000).toISOString();
  const { data: created, error: insertError } = await db.from("midad_payment_intents").insert({
    external_reference: reference, expected_amount: amount, asset: "USDC", network: "base",
    recipient_address: WALLET, status: "PENDING", expires_at: expiresAt,
    public_token_hash: tokenHash, metadata: { chain_id: 8453, token_contract: TOKEN, decimals: 6, confirmations_required: 3, ...(product ? { product_code: product.code } : {}) }
  }).select("id,external_reference,expected_amount,asset,network,recipient_address,status,expires_at").single();
  if (insertError) return reply({ ok: false, error: "invoice_creation_failed" }, 500);

  return reply({
    ok: true, invoice: created, checkout_url: BASE_URL + "?token=" + rawToken,
    payment: { network: "Base", chain_id: 8453, asset: "USDC", token_contract: TOKEN, decimals: 6, recipient: WALLET },
    ...(product ? { product: { code: product.code, title: product.title, amount: product.amount, currency: "USDC", description: product.description } } : {}),
    status_token: rawToken, status_endpoint: BASE_URL,
    note: "Send the exact USDC amount on Base. Payment is marked PAID only after independently verified finalized receipt matching."
  }, 201);
});