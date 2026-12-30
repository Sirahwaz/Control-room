-- Fail closed when a shared receive address and amount cannot identify one invoice.
-- Serialize invoice insertion and receipt reconciliation on the same payment tuple.
create or replace function public.midad_lock_payment_match_key()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  perform pg_advisory_xact_lock(
    hashtextextended(
      concat_ws('|', upper(new.asset), lower(new.network), lower(new.recipient_address), trim_scale(new.expected_amount)::text),
      0
    )
  );
  return new;
end;
$function$;

drop trigger if exists midad_payment_intents_match_key_lock on public.midad_payment_intents;
create trigger midad_payment_intents_match_key_lock
before insert on public.midad_payment_intents
for each row execute function public.midad_lock_payment_match_key();

revoke all on function public.midad_lock_payment_match_key() from public, anon, authenticated;

create or replace function public.midad_reconcile_base_usdc_receipts()
returns jsonb
language plpgsql
set search_path = ''
as $function$
declare
  v_matched integer := 0;
  v_review integer := 0;
  v_candidates integer := 0;
  v_intent_id uuid;
  r record;
begin
  for r in
    select wr.id, wr.wallet_id, wr.tx_hash, wr.asset, wr.mint, wr.network,
           wr.amount, wr.commitment, wr.evidence, wr.detected_at, w.address
    from public.midad_wallet_receipts wr
    join public.midad_wallets w on w.id = wr.wallet_id
    where wr.direction = 'inbound'
      and wr.asset = 'USDC'
      and wr.network = 'base'
      and lower(coalesce(wr.mint, '')) = lower('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913')
      and coalesce((wr.evidence->>'independently_verified')::boolean, false) = true
      and wr.evidence->>'chain_id' = '8453'
      and lower(coalesce(wr.evidence->>'recipient', '')) = lower(w.address)
      and lower(coalesce(wr.evidence->>'contract_address', wr.evidence->>'token_contract', '')) = lower('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913')
      and (wr.commitment = 'finalized' or coalesce((wr.evidence->>'confirmations')::integer, 0) >= 3)
      and coalesce(wr.evidence->>'reconciliation_state', '') not in ('REVIEW', 'MATCHED')
      and not exists (select 1 from public.midad_payment_intents pi where pi.receipt_id = wr.id)
    order by wr.detected_at
  loop
    perform pg_advisory_xact_lock(
      hashtextextended(
        concat_ws('|', upper(r.asset), lower(r.network), lower(r.address), trim_scale(r.amount)::text),
        0
      )
    );

    if exists (select 1 from public.midad_payment_intents pi where pi.receipt_id = r.id)
       or exists (
         select 1 from public.midad_wallet_receipts wr2
         where wr2.id = r.id and wr2.evidence->>'reconciliation_state' in ('REVIEW', 'MATCHED')
       ) then
      continue;
    end if;

    select count(*) into v_candidates
    from public.midad_payment_intents pi
    where pi.status = 'PENDING'
      and pi.asset = r.asset
      and pi.network = r.network
      and lower(pi.recipient_address) = lower(r.address)
      and pi.expected_amount = r.amount
      and (pi.expires_at is null or pi.expires_at >= r.detected_at);

    if v_candidates = 1 then
      select pi.id into v_intent_id
      from public.midad_payment_intents pi
      where pi.status = 'PENDING'
        and pi.asset = r.asset
        and pi.network = r.network
        and lower(pi.recipient_address) = lower(r.address)
        and pi.expected_amount = r.amount
        and (pi.expires_at is null or pi.expires_at >= r.detected_at)
      order by pi.created_at
      limit 1
      for update skip locked;

      if v_intent_id is not null then
        update public.midad_payment_intents
        set status = 'PAID',
            receipt_id = r.id,
            paid_at = now(),
            updated_at = now(),
            metadata = metadata || jsonb_build_object(
              'matched_tx_hash', r.tx_hash,
              'match_rule', 'unique_exact_amount_asset_network_recipient_finality'
            )
        where id = v_intent_id and status = 'PENDING';

        if found then
          update public.midad_wallet_receipts
          set evidence = evidence || jsonb_build_object('reconciliation_state', 'MATCHED')
          where id = r.id;
          v_matched := v_matched + 1;
        end if;
      end if;
      v_intent_id := null;

    elsif v_candidates > 1 then
      update public.midad_payment_intents
      set status = 'REVIEW',
          updated_at = now(),
          metadata = metadata || jsonb_build_object(
            'payment_review_reason', 'ambiguous_exact_amount_match',
            'review_receipt_id', r.id,
            'review_tx_hash', r.tx_hash
          )
      where status = 'PENDING'
        and asset = r.asset
        and network = r.network
        and lower(recipient_address) = lower(r.address)
        and expected_amount = r.amount
        and (expires_at is null or expires_at >= r.detected_at);

      update public.midad_wallet_receipts
      set evidence = evidence || jsonb_build_object('reconciliation_state', 'REVIEW', 'review_reason', 'ambiguous_exact_amount_match')
      where id = r.id;
      v_review := v_review + 1;

    elsif exists (
      select 1 from public.midad_payment_intents pi
      where pi.status = 'PENDING'
        and pi.asset = r.asset
        and pi.network = r.network
        and lower(pi.recipient_address) = lower(r.address)
        and (pi.expires_at is null or pi.expires_at >= r.detected_at)
    ) then
      update public.midad_payment_intents
      set status = 'REVIEW',
          updated_at = now(),
          metadata = metadata || jsonb_build_object(
            'payment_review_reason', 'amount_mismatch',
            'review_receipt_id', r.id,
            'review_tx_hash', r.tx_hash,
            'observed_amount', r.amount
          )
      where status = 'PENDING'
        and asset = r.asset
        and network = r.network
        and lower(recipient_address) = lower(r.address)
        and (expires_at is null or expires_at >= r.detected_at);

      update public.midad_wallet_receipts
      set evidence = evidence || jsonb_build_object('reconciliation_state', 'REVIEW', 'review_reason', 'amount_mismatch')
      where id = r.id;
      v_review := v_review + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'matched', v_matched,
    'needs_review', v_review,
    'settlement', 'database_status_only',
    'transfers', 0,
    'signatures', 0
  );
end;
$function$;
