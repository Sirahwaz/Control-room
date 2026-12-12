import { authorizeInternalRequest } from "./auth.mjs";
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@6";
const H={"content-type":"application/json; charset=utf-8","access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type,authorization,x-midad-ingest-key,x-midad-autonomy-key"};
const REPO="Sirahwaz/Control-room",ISS="https://token.actions.githubusercontent.com",AUD="https://midad-ai",WF="MIDAD Forge Worker";
const JWKS=createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
const out=(x:any,s=200)=>new Response(JSON.stringify(x),{status:s,headers:H});
const clip=(v:any,n=9000)=>String(v??"").replace(/\s+/g," ").trim().slice(0,n);
const slug=(v:any)=>String(v||"app").toLowerCase().normalize("NFKD").replace(/[^\p{Letter}\p{Number}]+/gu,"-").replace(/^-+|-+$/g,"").slice(0,44)||"app";
const parse=(s:string)=>{const t=String(s||"").trim(),a=t.indexOf("{"),b=t.lastIndexOf("}");if(a>=0&&b>a){try{return JSON.parse(t.slice(a,b+1))}catch{}}return null};
const admin=()=>{const url=Deno.env.get("SUPABASE_URL")||"",key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";if(!url||!key)throw new Error("forge_admin_not_configured");return {url,key,db:createClient(url,key)}};
async function internal(req:Request){
 const url=Deno.env.get("SUPABASE_URL")||"",key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",a=Deno.env.get("MIDAD_INGEST_KEY")||"",b=Deno.env.get("MIDAD_AUTONOMY_KEY")||"";
 const headers={ingestHeader:req.headers.get("x-midad-ingest-key")||"",autonomyHeader:req.headers.get("x-midad-autonomy-key")||"",authorizationHeader:req.headers.get("authorization")||""};
 const configured={ingestKey:a,autonomyKey:b,serviceRoleKey:key,...headers};
 if(authorizeInternalRequest(configured))return true;
 if(!url||!key)return false;
 let v="";try{const db=createClient(url,key);const r=await db.rpc("midad_get_autonomy_key");v=typeof r?.data==="string"?r.data:""}catch{return false}
 return authorizeInternalRequest({...configured,vaultAutonomyKey:v});
}
async function oidc(req:Request){
 const t=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");if(!t)return {ok:false,error:"oidc_required"};
 try{const {payload}=await jwtVerify(t,JWKS,{issuer:ISS,audience:AUD});if(payload.repository!==REPO||payload.workflow!==WF||payload.ref&&payload.ref!=="refs/heads/main")return {ok:false,error:"oidc_scope_denied"};return {ok:true,payload}}catch(e){return {ok:false,error:"oidc_invalid",detail:clip(e,300)}}
}
async function ai(prompt:string){
 const {url,key}=admin(),ik=Deno.env.get("MIDAD_INGEST_KEY")||"";if(!ik)return {ok:false,error:"midad_ai_key_missing"};
 const r=await fetch(url+"/functions/v1/midad_control_room",{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+key,"x-midad-ingest-key":ik},body:JSON.stringify({action:"ai_assist",prompt,ai_mode:"forge"})});
 const t=await r.text();let j:any={};try{j=JSON.parse(t)}catch{j={raw:t}};if(!r.ok||j?.ok===false)return {ok:false,error:j?.error||j?.message||("AI HTTP "+r.status)};return {ok:true,text:j?.answer||j?.final||j?.message||""}
}
function safe(p:string){
 const x=String(p||"").replace(/\\/g,"/").replace(/^\.\/+/,""),l=x.toLowerCase();
 return !!x&&!x.startsWith("/")&&!x.includes("..")&&!x.includes("\0")&&!/(^|\/)\.env(?:\.|$)/.test(l)&&!/\.(pem|key|p12|pfx)$/i.test(l)&&!/(secret|credential|password|private[_-]?key)/i.test(l)&&!l.startsWith(".github/")
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:H});
 if(req.method==="GET"){if(!await internal(req))return out({ok:false,error:"forbidden"},403);const {db}=admin(),{count}=await db.from("midad_forge_runs").select("*",{count:"exact",head:true}).eq("status","QUEUED");return out({ok:true,service:"midad_forge",version:1,repo:REPO,queued:Number(count||0),depends_on_n8n:false})}
 if(req.method!=="POST")return out({ok:false,error:"method_not_allowed"},405);
 try{
  const body=await req.json().catch(()=>({})),action=String(body?.action||"").toLowerCase(),{db}=admin();
  if(["claim","prepare","complete"].includes(action)){
   const g=await oidc(req);if(!g.ok)return out(g,403);
   if(action==="claim"){
    const {data:p}=await db.from("midad_forge_projects").select("*").eq("repo_full_name",REPO).eq("enabled",true).maybeSingle();if(!p)return out({ok:false,error:"project_missing"},404);
    const {data:c}=await db.from("midad_forge_runs").select("*").eq("project_id",p.id).eq("status","QUEUED").order("created_at",{ascending:true}).limit(1),r=c?.[0];if(!r)return out({ok:true,claimed:false});
    const {data:x}=await db.from("midad_forge_runs").update({status:"CLAIMED",claimed_at:new Date().toISOString(),attempts:Number(r.attempts||0)+1,updated_at:new Date().toISOString()}).eq("id",r.id).eq("status","QUEUED").select("*").maybeSingle();if(!x)return out({ok:true,claimed:false,race_lost:true});
    await db.from("midad_forge_events").insert({run_id:r.id,stage:"claim",event_type:"worker_claimed",message:"Forge worker claimed run",payload:{workflow_run_id:g.payload?.run_id||null}});return out({ok:true,claimed:true,run:x});
   }
   const id=String(body?.run_id||"");if(!id)return out({ok:false,error:"run_id_required"},400);
   const {data:r}=await db.from("midad_forge_runs").select("*,project:midad_forge_projects(*)").eq("id",id).single();if(!r)return out({ok:false,error:"run_not_found"},404);
   if(action==="prepare"){
    if(!["CLAIMED","GENERATING"].includes(r.status))return out({ok:false,error:"bad_state",status:r.status},409);
    await db.from("midad_forge_runs").update({status:"GENERATING",updated_at:new Date().toISOString()}).eq("id",id);
    const p="You are the MIDAD Forge Architect. Turn the following request into a small real runnable application. Return JSON only with app_name, summary, architecture, files:[{path,content}], notes. Do not output secrets, .env files, private keys, GitHub workflows, shell scripts, or service-role keys. The worker will place files under a sandboxed forge workspace. Prefer a portable web/PWA/API stack, keep files concise and functional, and include package.json when needed. Do not depend on n8n.\nREQUEST:\n"+clip(r.prompt,7000)+"\nGOAL:\n"+clip(r.goal,1600);
    const a=await ai(p);if(!a.ok){await db.from("midad_forge_runs").update({status:"FAILED",error:a.error,updated_at:new Date().toISOString()}).eq("id",id);return out(a,502)}
    const raw=parse(a.text),files=Array.isArray(raw?.files)?raw.files:[];if(!files.length){await db.from("midad_forge_runs").update({status:"FAILED",error:"invalid_or_empty_manifest",updated_at:new Date().toISOString()}).eq("id",id);return out({ok:false,error:"invalid_or_empty_manifest"},502)}
    const d=String(r.project?.workspace_root||"forge-workspaces"),name=slug(raw?.app_name||r.goal),target=d+"/"+name+"-"+id.slice(0,8),safeFiles:any[]=[];
    for(const f of files.slice(0,32)){const rp=String(f?.path||"").trim(),c=typeof f?.content==="string"?f.content:"";if(!safe(rp)||!c)continue;if(new TextEncoder().encode(c).byteLength>60000)continue;safeFiles.push({path:target+"/"+rp,content:c})}
    if(!safeFiles.length){await db.from("midad_forge_runs").update({status:"FAILED",error:"safe_manifest_empty",updated_at:new Date().toISOString()}).eq("id",id);return out({ok:false,error:"safe_manifest_empty"},502)}
    const manifest={app_name:clip(raw?.app_name||name,120),summary:clip(raw?.summary,1200),architecture:raw?.architecture||{},target_dir:target,branch_name:"forge/"+name+"-"+id.slice(0,8),files:safeFiles,notes:Array.isArray(raw?.notes)?raw.notes.slice(0,12):[]};
    await db.from("midad_forge_runs").update({status:"READY",ready_at:new Date().toISOString(),manifest,spec:{app_name:manifest.app_name,summary:manifest.summary,architecture:manifest.architecture},branch_name:manifest.branch_name,updated_at:new Date().toISOString()}).eq("id",id);
    await db.from("midad_forge_events").insert({run_id:id,stage:"prepare",event_type:"manifest_ready",message:"Safe build manifest ready",payload:{files:safeFiles.length,target_dir:target}});
    return out({ok:true,run_id:id,status:"READY",manifest})
   }
   const status=String(body?.status||"FAILED").toUpperCase();if(!["BUILT","FAILED","REJECTED"].includes(status))return out({ok:false,error:"invalid_completion_status"},400);
   const patch={status,commit_sha:body?.commit_sha?String(body.commit_sha).slice(0,80):null,pr_url:body?.pr_url?String(body.pr_url).slice(0,500):null,build_report:body?.build_report&&typeof body.build_report==="object"?body.build_report:{},error:body?.error?clip(body.error,2500):null,completed_at:new Date().toISOString(),updated_at:new Date().toISOString()};
   const {data:done}=await db.from("midad_forge_runs").update(patch).eq("id",id).select("*").single();await db.from("midad_forge_events").insert({run_id:id,stage:"complete",event_type:"worker_completed",message:"Forge worker completed run",payload:{status,pr_url:patch.pr_url}});return out({ok:true,run:done})
  }
  if(!await internal(req))return out({ok:false,error:"forbidden"},403);
  if(action==="enqueue"){
   const mode=String(body?.mode||"build");if(!["build","refactor","repair","prototype","research_build"].includes(mode))return out({ok:false,error:"invalid_mode"},400);
   const repo=String(body?.repo_full_name||REPO),{data:p}=await db.from("midad_forge_projects").select("id").eq("repo_full_name",repo).eq("enabled",true).maybeSingle();if(!p)return out({ok:false,error:"project_missing"},404);
   const prompt=clip(body?.prompt,10000);if(!prompt)return out({ok:false,error:"prompt_required"},400);
   const {data:r}=await db.from("midad_forge_runs").insert({project_id:p.id,requested_by:body?.requested_by?String(body.requested_by).slice(0,120):null,prompt,goal:clip(body?.goal||prompt,1600),mode,status:"QUEUED"}).select("*").single();
   if(!r)return out({ok:false,error:"enqueue_failed"},500);await db.from("midad_forge_events").insert({run_id:r.id,stage:"intake",event_type:"run_enqueued",message:"Forge request queued",payload:{mode,repo}});return out({ok:true,run_id:r.id,status:"QUEUED"})
  }
  if(action==="status"){const id=String(body?.run_id||"");const {data:r}=await db.from("midad_forge_runs").select("*,project:midad_forge_projects(name,repo_full_name)").eq("id",id).maybeSingle();return r?out({ok:true,run:r}):out({ok:false,error:"run_not_found"},404)}
  if(action==="queue"){const {data:r}=await db.from("midad_forge_runs").select("id,prompt,mode,status,branch_name,pr_url,created_at,updated_at,error").order("created_at",{ascending:false}).limit(12);return out({ok:true,runs:r||[]})}
  return out({ok:false,error:"unknown_action"},400)
 }catch(e){return out({ok:false,error:clip(e,1500)},500)}
});