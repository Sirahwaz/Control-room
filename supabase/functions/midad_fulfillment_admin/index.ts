import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ALLOWED_ORIGIN = "https://btkxsrqjgriaafzsacei.supabase.co";
const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const headers = {
  "access-control-allow-origin": ALLOWED_ORIGIN,
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, apikey",
  "content-type": "application/json",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "vary": "Origin",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && origin !== ALLOWED_ORIGIN) {
    return reply({ ok: false, error: "origin_not_allowed" }, 403);
  }
  if (req.method === "OPTIONS") {
    if (origin !== ALLOWED_ORIGIN) {
      return reply({ ok: false, error: "origin_not_allowed" }, 403);
    }
    return new Response(null, { status: 204, headers });
  }
  if (!["GET", "POST"].includes(req.method)) return reply({ok:false,error:"method_not_allowed"},405);
  if (!SUPABASE_URL || !SERVICE_KEY) return reply({ok:false,error:"service_unavailable"},503);

  const auth = req.headers.get("authorization") || "";
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return reply({ok:false,error:"unauthorized"},401);
  const { data: userData, error: userError } = await db.auth.getUser(match[1]);
  const user = userData?.user;
  if (userError || !user || user.app_metadata?.midad_role !== "admin") {
    return reply({ok:false,error:"forbidden"},403);
  }

  if (req.method === "GET") {
    const url = new URL(req.url);
    const allowed = new Set(["AWAITING_CUSTOMER_INPUT","READY_FOR_REVIEW","IN_PROGRESS","DELIVERED","ON_HOLD","NEEDS_CLASSIFICATION"]);
    const status = url.searchParams.get("status");
    if (status && !allowed.has(status)) return reply({ok:false,error:"invalid_status_filter"},400);
    const limitRaw = Number(url.searchParams.get("limit") || 30);
    const limit = Number.isInteger(limitRaw) ? Math.min(50,Math.max(1,limitRaw)) : 30;
    let q = db.from("midad_fulfillment_jobs")
      .select("id,payment_intent_id,receipt_id,product_code,status,paid_at,created_at,updated_at,delivery_reference")
      .order("created_at",{ascending:false}).limit(limit);
    if (status) q = q.eq("status",status);
    const {data: jobs,error} = await q;
    if (error) return reply({ok:false,error:"jobs_lookup_failed"},503);
    const ids = (jobs || []).map((j:any)=>j.payment_intent_id);
    const jobIds = (jobs || []).map((j:any)=>j.id);
    const [payments,submissions,events] = await Promise.all([
      ids.length ? db.from("midad_payment_intents").select("id,external_reference,expected_amount,asset,network,status,paid_at").in("id",ids) : Promise.resolve({data:[],error:null}),
      jobIds.length ? db.from("midad_fulfillment_submissions").select("job_id,checkout_url,issue_summary,expected_outcome,technology_stack,sanitized_evidence,submitted_at").in("job_id",jobIds) : Promise.resolve({data:[],error:null}),
      jobIds.length ? db.from("midad_fulfillment_events").select("id,job_id,event_type,from_status,to_status,note,created_at").in("job_id",jobIds).order("created_at",{ascending:false}) : Promise.resolve({data:[],error:null})
    ]);
    if (payments.error || submissions.error || events.error) return reply({ok:false,error:"details_lookup_failed"},503);
    const paymentMap = new Map((payments.data||[]).map((x:any)=>[x.id,x]));
    const submissionMap = new Map((submissions.data||[]).map((x:any)=>[x.job_id,x]));
    const eventMap = new Map<string,any[]>();
    for (const e of events.data||[]) {
      const arr = eventMap.get(e.job_id)||[];
      if (arr.length<10) arr.push(e);
      eventMap.set(e.job_id,arr);
    }
    const result = (jobs||[]).map((j:any)=>({
      ...j,
      payment: paymentMap.get(j.payment_intent_id)||null,
      customer_submission: submissionMap.get(j.id)||null,
      audit_events: eventMap.get(j.id)||[]
    }));
    return reply({ok:true,jobs:result,limit});
  }

  let body: Record<string,unknown>;
  try { body = await req.json(); } catch { return reply({ok:false,error:"invalid_json"},400); }
  const action = typeof body.action==="string" ? body.action : "";
  const jobId = typeof body.job_id==="string" ? body.job_id : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId)) {
    return reply({ok:false,error:"invalid_job_id"},400);
  }
  if (!["start","deliver","hold","resume"].includes(action)) return reply({ok:false,error:"invalid_action"},400);
  const note = typeof body.note==="string" ? body.note.trim() : "";
  if ((action==="deliver" || action==="hold" || action==="resume") && (note.length<8 || note.length>2000)) {
    return reply({ok:false,error:"note_required"},400);
  }
  const {data,error} = await db.rpc("midad_admin_transition_fulfillment",{
    p_job_id:jobId,
    p_action:action,
    p_actor_user_id:user.id,
    p_note:note || null
  });
  if (error) return reply({ok:false,error:"transition_failed"},503);
  if (!data?.ok) return reply({ok:false,error:data?.error||"transition_rejected",current_status:data?.current_status||null},409);
  return reply(data,200);
});
