-- RECOVERED FROM: supabase_migrations.schema_migrations.statements[1] on project btkxsrqjgriaafzsacei
-- Provenance: exact SQL statement text recorded by Supabase for the applied migration.
-- This is a ledger-based recovery, not a byte-for-byte recovery of the original Git file.
-- Do not re-apply to the production project; validate on a disposable database first.

create table if not exists public.midad_fulfillment_submissions (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references public.midad_fulfillment_jobs(id) on delete restrict,
  checkout_url text not null,
  issue_summary text not null,
  expected_outcome text not null,
  technology_stack text,
  sanitized_evidence text,
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint midad_fulfillment_submissions_checkout_url_https check (checkout_url ~ '^https://'),
  constraint midad_fulfillment_submissions_issue_len check (char_length(issue_summary) between 20 and 4000),
  constraint midad_fulfillment_submissions_outcome_len check (char_length(expected_outcome) between 10 and 2000),
  constraint midad_fulfillment_submissions_stack_len check (technology_stack is null or char_length(technology_stack) <= 500),
  constraint midad_fulfillment_submissions_evidence_len check (sanitized_evidence is null or char_length(sanitized_evidence) <= 8000)
);

alter table public.midad_fulfillment_submissions enable row level security;
revoke all on public.midad_fulfillment_submissions from anon, authenticated;
grant all on public.midad_fulfillment_submissions to service_role;

create or replace function public.midad_submit_fulfillment_intake(
  p_status_token_hash text,
  p_checkout_url text,
  p_issue_summary text,
  p_expected_outcome text,
  p_technology_stack text,
  p_sanitized_evidence text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_intent public.midad_payment_intents%rowtype;
  v_job public.midad_fulfillment_jobs%rowtype;
  v_existing public.midad_fulfillment_submissions%rowtype;
  v_submission_id uuid;
begin
  if p_status_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok',false,'error','not_eligible');
  end if;

  select * into v_intent
  from public.midad_payment_intents
  where public_token_hash = p_status_token_hash
  limit 1;

  if not found or v_intent.status <> 'PAID'
     or v_intent.asset <> 'USDC' or v_intent.network <> 'base'
     or v_intent.metadata->>'product_code' <> 'single-path-checkout-diagnostic-v1' then
    return jsonb_build_object('ok',false,'error','not_eligible');
  end if;

  select * into v_job
  from public.midad_fulfillment_jobs
  where payment_intent_id = v_intent.id
  limit 1;

  if not found then
    return jsonb_build_object('ok',false,'error','not_eligible');
  end if;

  if v_job.status = 'READY_FOR_REVIEW' then
    select * into v_existing from public.midad_fulfillment_submissions where job_id=v_job.id;
    if found
       and v_existing.checkout_url = p_checkout_url
       and v_existing.issue_summary = p_issue_summary
       and v_existing.expected_outcome = p_expected_outcome
       and v_existing.technology_stack is not distinct from p_technology_stack
       and v_existing.sanitized_evidence is not distinct from p_sanitized_evidence then
      return jsonb_build_object('ok',true,'state','already_submitted','submission_id',v_existing.id);
    end if;
    return jsonb_build_object('ok',false,'error','submission_locked');
  end if;

  if v_job.status <> 'AWAITING_CUSTOMER_INPUT' then
    return jsonb_build_object('ok',false,'error','not_eligible');
  end if;

  insert into public.midad_fulfillment_submissions
    (job_id,checkout_url,issue_summary,expected_outcome,technology_stack,sanitized_evidence)
  values
    (v_job.id,p_checkout_url,p_issue_summary,p_expected_outcome,p_technology_stack,p_sanitized_evidence)
  on conflict (job_id) do nothing
  returning id into v_submission_id;

  if v_submission_id is null then
    return jsonb_build_object('ok',false,'error','submission_locked');
  end if;

  update public.midad_fulfillment_jobs
  set status='READY_FOR_REVIEW', updated_at=now()
  where id=v_job.id and status='AWAITING_CUSTOMER_INPUT';

  if not found then
    raise exception 'fulfillment state changed during intake';
  end if;

  return jsonb_build_object('ok',true,'state','submitted','submission_id',v_submission_id);
end;
$function$;

revoke all on function public.midad_submit_fulfillment_intake(text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.midad_submit_fulfillment_intake(text,text,text,text,text,text) to service_role;
