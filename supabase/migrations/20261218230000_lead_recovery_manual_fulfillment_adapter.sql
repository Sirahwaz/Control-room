begin;

-- Register the Lead Recovery Starter Kit while preserving the verified-receipt gate.
-- The adapter is manual-only; its worker path must not invoke an external model.
create or replace function public.midad_enqueue_store_fulfillment_after_verified_payment()
returns trigger language plpgsql security definer set search_path = pg_catalog, public
as $function$
declare
  v_intent public.midad_payment_intents%rowtype;
  v_receipt record;
  v_receipt_count integer := 0;
  v_job_id uuid;
  v_adapter text;
  v_status text;
  v_expected_mint text;
begin
  if new.status <> 'PAID' or new.paid_at is null then return new; end if;

  select * into v_intent from public.midad_payment_intents
  where id = new.payment_intent_id for share;
  if not found
     or v_intent.id is distinct from new.payment_intent_id
     or v_intent.status <> 'paid'
     or v_intent.reconciliation_status <> 'matched'
     or v_intent.paid_at is null
     or nullif(v_intent.received_tx_hash, '') is null
     or coalesce(v_intent.metadata->>'created_by','') <> 'midad_public_checkout_v1'
     or coalesce(v_intent.metadata->>'product_id','') <> new.product_id then
    return new;
  end if;

  v_expected_mint := case
    when lower(v_intent.network) = 'base' and upper(v_intent.settlement_asset) = 'USDC' then '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'
    when lower(v_intent.network) = 'solana' and upper(v_intent.settlement_asset) = 'USDC' then 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
    when lower(v_intent.network) = 'solana' and upper(v_intent.settlement_asset) = 'USDT' then 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'
    else null end;
  if v_expected_mint is null then return new; end if;

  select count(*)::integer into v_receipt_count
  from public.midad_wallet_receipts r
  where r.matched_payment_intent_id = v_intent.id
    and (case when lower(v_intent.network) = 'base' then lower(r.tx_hash) = lower(v_intent.received_tx_hash) else r.tx_hash = v_intent.received_tx_hash end)
    and r.asset = v_intent.settlement_asset
    and lower(r.network) = lower(v_intent.network)
    and r.direction = 'inbound'
    and abs(r.amount - v_intent.quoted_crypto_amount) < 0.0000005
    and (case when lower(v_intent.network) = 'base' then lower(coalesce(r.mint,'')) = lower(v_expected_mint) else coalesce(r.mint,'') = v_expected_mint end);
  if v_receipt_count <> 1 then return new; end if;

  select r.id, r.tx_hash, r.asset, r.network, r.amount, r.mint, r.commitment, r.detected_at, r.evidence
  into v_receipt
  from public.midad_wallet_receipts r
  where r.matched_payment_intent_id = v_intent.id
    and (case when lower(v_intent.network) = 'base' then lower(r.tx_hash) = lower(v_intent.received_tx_hash) else r.tx_hash = v_intent.received_tx_hash end)
    and r.asset = v_intent.settlement_asset
    and lower(r.network) = lower(v_intent.network)
    and r.direction = 'inbound'
    and abs(r.amount - v_intent.quoted_crypto_amount) < 0.0000005
    and (case when lower(v_intent.network) = 'base' then lower(coalesce(r.mint,'')) = lower(v_expected_mint) else coalesce(r.mint,'') = v_expected_mint end)
  limit 1;

  v_adapter := case new.product_id
    when 'payment-path-mini-v1' then 'checkout_diagnostic_v1'
    when 'miner-microscope-v1' then 'miner_microscope_v1'
    when 'opportunity-radar-v1' then 'opportunity_radar_v1'
    when 'research-revenue-sprint-v1' then 'research_revenue_sprint_v1'
    when 'bug-fix-sprint-v1' then 'bug_fix_sprint_v1'
    when 'data-rescue-pack-v1' then 'data_rescue_pack_v1'
    when 'decision-research-brief-v1' then 'decision_research_brief_v1'
    when 'code-health-review-v1' then 'code_health_review_v1'
    when 'lead-recovery-starter-v1' then 'lead_recovery_starter_v1'
    else null end;
  v_status := case when v_adapter is null then 'MANUAL_REVIEW'
    when length(btrim(coalesce(new.customer_requirements,''))) = 0 then 'WAITING_FOR_INPUT'
    else 'QUEUED' end;

  insert into public.midad_store_fulfillment_jobs
    (order_id, payment_intent_id, product_id, adapter_key, status, input_snapshot, payment_evidence)
  values (new.id, v_intent.id, new.product_id, coalesce(v_adapter,'unknown_product'), v_status,
    jsonb_build_object('product_id',new.product_id,'requirements',coalesce(new.customer_requirements,'')),
    jsonb_build_object('verification_source','midad_payment_verifier','payment_intent_id',v_intent.id,
      'receipt_id',v_receipt.id,'tx_hash',v_receipt.tx_hash,'asset',v_receipt.asset,'network',v_receipt.network,
      'amount',v_receipt.amount,'mint',v_receipt.mint,'commitment',v_receipt.commitment,
      'detected_at',v_receipt.detected_at,'receipt_evidence',coalesce(v_receipt.evidence,'{}'::jsonb),
      'verified_at',v_intent.verified_at,'paid_at',v_intent.paid_at))
  on conflict (order_id) do nothing returning id into v_job_id;

  if v_job_id is null then
    select id into v_job_id from public.midad_store_fulfillment_jobs where order_id = new.id;
  else
    insert into public.midad_store_fulfillment_evidence(job_id,order_id,event_type,evidence)
    values (v_job_id,new.id,'PAYMENT_VERIFIED',jsonb_build_object('payment_intent_id',v_intent.id,
      'receipt_id',v_receipt.id,'tx_hash',v_receipt.tx_hash,'asset',v_receipt.asset,'network',v_receipt.network,
      'amount',v_receipt.amount,'verified_at',v_intent.verified_at,'paid_at',v_intent.paid_at));
    if v_status = 'WAITING_FOR_INPUT' then
      insert into public.midad_store_fulfillment_evidence(job_id,order_id,event_type,evidence)
      values (v_job_id,new.id,'INPUT_REQUIRED',jsonb_build_object('reason','customer_requirements_missing','product_id',new.product_id));
    elsif v_status = 'MANUAL_REVIEW' then
      insert into public.midad_store_fulfillment_evidence(job_id,order_id,event_type,evidence)
      values (v_job_id,new.id,'MANUAL_REVIEW',jsonb_build_object('reason','no_adapter_registered','product_id',new.product_id));
    end if;
  end if;
  update public.midad_store_orders set fulfillment_job_id = v_job_id, updated_at = now()
  where id = new.id and fulfillment_job_id is distinct from v_job_id;
  return new;
end;
$function$;

commit;
