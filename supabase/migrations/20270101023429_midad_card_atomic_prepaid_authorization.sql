begin;

alter table public.midad_card_authorizations add column expires_at timestamptz;

create table public.midad_card_authorization_events (
  id uuid primary key default gen_random_uuid(),
  authorization_id uuid not null references public.midad_card_authorizations(id) on delete restrict,
  event_type text not null check (event_type in ('CAPTURE','REVERSAL','EXPIRY')),
  idempotency_key text not null unique check (length(idempotency_key) between 8 and 180),
  amount_minor bigint not null check (amount_minor > 0),
  journal_id uuid not null references public.midad_card_ledger_journals(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (authorization_id,event_type)
);
create index midad_card_auth_events_auth_idx on public.midad_card_authorization_events(authorization_id,created_at);

create or replace function public.midad_card_guard_authorization_status()
returns trigger language plpgsql set search_path = ''
as $function$
begin
  if new.status is distinct from old.status and
     (old.status <> 'AUTHORIZED' or new.status not in ('CAPTURED','REVERSED','EXPIRED')) then
    raise exception using errcode='23514',message='MIDAD_CARD_INVALID_AUTHORIZATION_TRANSITION';
  end if;
  return new;
end;
$function$;
create trigger midad_card_authorization_status_guard
before update on public.midad_card_authorizations
for each row execute function public.midad_card_guard_authorization_status();
create trigger midad_card_authorization_events_append_only
before update or delete on public.midad_card_authorization_events
for each row execute function public.midad_card_reject_ledger_mutation();

create or replace function public.midad_card_authorize_prepaid(
  p_card_id uuid,p_idempotency_key text,p_amount_minor bigint,p_currency text,
  p_merchant_ref text default null,p_merchant_category_code text default null,
  p_provider_code text default 'midad_internal',p_provider_authorization_ref text default null,
  p_occurred_at timestamptz default now()
)
returns table(authorization_id uuid,decision text,reason_code text,available_balance_minor bigint,created boolean)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_card record; v_existing record; v_auth_id uuid; v_balance numeric:=0;
  v_reason text; v_decision text; v_expiry_end date; v_post record;
begin
  if p_card_id is null or p_idempotency_key is null or length(trim(p_idempotency_key))<8 or length(p_idempotency_key)>200 then
    raise exception using errcode='22023',message='MIDAD_CARD_INVALID_AUTHORIZATION_REQUEST';
  end if;
  if p_amount_minor is null or p_amount_minor<=0 then raise exception using errcode='22023',message='MIDAD_CARD_INVALID_AMOUNT_MINOR'; end if;
  if p_currency is null or p_currency !~ '^[A-Z]{3}$' then raise exception using errcode='22023',message='MIDAD_CARD_INVALID_CURRENCY'; end if;
  if p_provider_code is null or p_provider_code !~ '^[a-z0-9_]{2,48}$' then raise exception using errcode='22023',message='MIDAD_CARD_INVALID_PROVIDER_CODE'; end if;
  if p_merchant_category_code is not null and p_merchant_category_code !~ '^[0-9]{4}$' then raise exception using errcode='22023',message='MIDAD_CARD_INVALID_MCC'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key,0));
  select a.* into v_existing from public.midad_card_authorizations a where a.idempotency_key=p_idempotency_key;
  if found then
    if v_existing.card_id<>p_card_id or v_existing.amount_minor<>p_amount_minor or v_existing.currency<>p_currency
       or v_existing.provider_code<>p_provider_code
       or v_existing.provider_authorization_ref is distinct from p_provider_authorization_ref
       or v_existing.merchant_ref is distinct from p_merchant_ref
       or v_existing.merchant_category_code is distinct from p_merchant_category_code then
      raise exception using errcode='23505',message='MIDAD_CARD_IDEMPOTENCY_KEY_REUSE_CONFLICT';
    end if;
    select coalesce(sum(case when e.side='CREDIT' then e.amount_minor else -e.amount_minor end),0)
      into v_balance
    from public.midad_card_ledger_entries e
    where e.ledger_account_id=(select ca.available_ledger_account_id from public.midad_cards c
      join public.midad_card_accounts ca on ca.id=c.card_account_id where c.id=p_card_id);
    authorization_id:=v_existing.id;decision:=v_existing.decision;reason_code:=v_existing.reason_code;
    available_balance_minor:=v_balance::bigint;created:=false;return next;return;
  end if;

  select c.id as card_id,c.card_account_id,c.provider_code as card_provider_code,c.status as card_status,
         c.expiry_month,c.expiry_year,a.owner_user_id,a.status as account_status,a.funding_model,
         a.currency as account_currency,a.available_ledger_account_id,a.hold_ledger_account_id
    into v_card
  from public.midad_cards c join public.midad_card_accounts a on a.id=c.card_account_id
  where c.id=p_card_id for update of c,a;
  if not found then raise exception using errcode='P0002',message='MIDAD_CARD_NOT_FOUND'; end if;

  select coalesce(sum(case when e.side='CREDIT' then e.amount_minor else -e.amount_minor end),0)
    into v_balance from public.midad_card_ledger_entries e
    where e.ledger_account_id=v_card.available_ledger_account_id;

  if v_card.card_status<>'ACTIVE' then v_reason:='CARD_NOT_ACTIVE';
  elsif v_card.account_status<>'ACTIVE' then v_reason:='ACCOUNT_NOT_ACTIVE';
  elsif v_card.funding_model<>'PREPAID' then v_reason:='FUNDING_MODEL_NOT_SUPPORTED';
  elsif v_card.account_currency<>p_currency then v_reason:='CURRENCY_MISMATCH';
  elsif v_card.card_provider_code<>p_provider_code then v_reason:='ISSUER_PROVIDER_MISMATCH';
  elsif v_card.expiry_month is null or v_card.expiry_year is null then v_reason:='CARD_EXPIRY_MISSING';
  else
    v_expiry_end:=(make_date(v_card.expiry_year::integer,v_card.expiry_month::integer,1)+interval '1 month'-interval '1 day')::date;
    if p_occurred_at::date>v_expiry_end then v_reason:='CARD_EXPIRED';
    elsif v_balance<0 then v_reason:='INVALID_LEDGER_BALANCE';
    elsif v_balance<p_amount_minor then v_reason:='INSUFFICIENT_AVAILABLE_BALANCE';
    end if;
  end if;
  if v_reason is null then v_decision:='APPROVE'; else v_decision:='DECLINE'; end if;

  insert into public.midad_card_authorizations(
    card_id,provider_code,provider_authorization_ref,idempotency_key,amount_minor,currency,
    decision,status,merchant_ref,merchant_category_code,reason_code,occurred_at,expires_at
  ) values (
    p_card_id,p_provider_code,p_provider_authorization_ref,p_idempotency_key,p_amount_minor,p_currency,
    v_decision,case when v_decision='APPROVE' then 'AUTHORIZED' else 'DECLINED' end,
    p_merchant_ref,p_merchant_category_code,v_reason,coalesce(p_occurred_at,now()),
    case when v_decision='APPROVE' then coalesce(p_occurred_at,now())+interval '7 days' else null end
  ) returning id into v_auth_id;

  if v_decision='APPROVE' then
    select * into v_post from public.midad_card_post_journal(
      'auth_hold:'||v_auth_id::text,'PREPAID_AUTH_HOLD','PREPAID',p_currency,
      jsonb_build_array(
        jsonb_build_object('ledger_account_id',v_card.available_ledger_account_id,'side','DEBIT','amount_minor',p_amount_minor),
        jsonb_build_object('ledger_account_id',v_card.hold_ledger_account_id,'side','CREDIT','amount_minor',p_amount_minor)
      ),'CARD_AUTHORIZATION',v_auth_id::text
    );
    v_balance:=v_balance-p_amount_minor;
  end if;
  authorization_id:=v_auth_id;decision:=v_decision;reason_code:=v_reason;
  available_balance_minor:=v_balance::bigint;created:=true;return next;
end;
$function$;

create or replace function public.midad_card_capture_authorization(p_authorization_id uuid,p_idempotency_key text)
returns table(event_id uuid,journal_id uuid,event_type text,created boolean)
language plpgsql security definer set search_path = ''
as $function$
declare v_auth record;v_event record;v_settlement_id uuid;v_journal record;v_event_id uuid;
begin
  if p_authorization_id is null or p_idempotency_key is null or length(trim(p_idempotency_key))<8 or length(p_idempotency_key)>180 then
    raise exception using errcode='22023',message='MIDAD_CARD_INVALID_CAPTURE_REQUEST';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key,0));
  select e.* into v_event from public.midad_card_authorization_events e where e.idempotency_key=p_idempotency_key;
  if found then
    if v_event.authorization_id<>p_authorization_id or v_event.event_type<>'CAPTURE' then raise exception using errcode='23505',message='MIDAD_CARD_IDEMPOTENCY_KEY_REUSE_CONFLICT'; end if;
    event_id:=v_event.id;journal_id:=v_event.journal_id;event_type:=v_event.event_type;created:=false;return next;return;
  end if;
  select a.* into v_auth from public.midad_card_authorizations a where a.id=p_authorization_id for update;
  if not found then raise exception using errcode='P0002',message='MIDAD_CARD_AUTHORIZATION_NOT_FOUND'; end if;
  if v_auth.status<>'AUTHORIZED' then raise exception using errcode='23514',message='MIDAD_CARD_AUTHORIZATION_NOT_OPEN'; end if;
  if exists(select 1 from public.midad_card_authorization_events e where e.authorization_id=p_authorization_id) then raise exception using errcode='23514',message='MIDAD_CARD_AUTHORIZATION_ALREADY_SETTLED'; end if;
  select la.id into v_settlement_id from public.midad_card_ledger_accounts la
  where la.owner_user_id is null and la.account_code='PREPAID_ISSUER_SETTLEMENT_PAYABLE' and la.funding_model='SYSTEM'
    and la.currency=v_auth.currency and la.status='ACTIVE';
  if v_settlement_id is null then raise exception using errcode='55000',message='MIDAD_CARD_SETTLEMENT_ACCOUNT_MISSING'; end if;
  select * into v_journal from public.midad_card_post_journal(
    'capture:'||p_idempotency_key,'PREPAID_CAPTURE','PREPAID',v_auth.currency,
    jsonb_build_array(
      jsonb_build_object('ledger_account_id',(select ca.hold_ledger_account_id from public.midad_cards c join public.midad_card_accounts ca on ca.id=c.card_account_id where c.id=v_auth.card_id),'side','DEBIT','amount_minor',v_auth.amount_minor),
      jsonb_build_object('ledger_account_id',v_settlement_id,'side','CREDIT','amount_minor',v_auth.amount_minor)
    ),'CARD_AUTHORIZATION',p_authorization_id::text
  );
  insert into public.midad_card_authorization_events(authorization_id,event_type,idempotency_key,amount_minor,journal_id)
  values(p_authorization_id,'CAPTURE',p_idempotency_key,v_auth.amount_minor,v_journal.journal_id) returning id into v_event_id;
  update public.midad_card_authorizations set status='CAPTURED' where id=p_authorization_id;
  event_id:=v_event_id;journal_id:=v_journal.journal_id;event_type:='CAPTURE';created:=true;return next;
end;
$function$;

create or replace function public.midad_card_reverse_authorization(p_authorization_id uuid,p_idempotency_key text)
returns table(event_id uuid,journal_id uuid,event_type text,created boolean)
language plpgsql security definer set search_path = ''
as $function$
declare v_auth record;v_event record;v_card_account record;v_journal record;v_event_id uuid;
begin
  if p_authorization_id is null or p_idempotency_key is null or length(trim(p_idempotency_key))<8 or length(p_idempotency_key)>180 then
    raise exception using errcode='22023',message='MIDAD_CARD_INVALID_REVERSAL_REQUEST';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key,0));
  select e.* into v_event from public.midad_card_authorization_events e where e.idempotency_key=p_idempotency_key;
  if found then
    if v_event.authorization_id<>p_authorization_id or v_event.event_type<>'REVERSAL' then raise exception using errcode='23505',message='MIDAD_CARD_IDEMPOTENCY_KEY_REUSE_CONFLICT'; end if;
    event_id:=v_event.id;journal_id:=v_event.journal_id;event_type:=v_event.event_type;created:=false;return next;return;
  end if;
  select a.* into v_auth from public.midad_card_authorizations a where a.id=p_authorization_id for update;
  if not found then raise exception using errcode='P0002',message='MIDAD_CARD_AUTHORIZATION_NOT_FOUND'; end if;
  if v_auth.status<>'AUTHORIZED' then raise exception using errcode='23514',message='MIDAD_CARD_AUTHORIZATION_NOT_OPEN'; end if;
  if exists(select 1 from public.midad_card_authorization_events e where e.authorization_id=p_authorization_id) then raise exception using errcode='23514',message='MIDAD_CARD_AUTHORIZATION_ALREADY_SETTLED'; end if;
  select ca.* into v_card_account from public.midad_cards c join public.midad_card_accounts ca on ca.id=c.card_account_id where c.id=v_auth.card_id for update of ca;
  select * into v_journal from public.midad_card_post_journal(
    'reverse:'||p_idempotency_key,'PREPAID_AUTH_RELEASE','PREPAID',v_auth.currency,
    jsonb_build_array(
      jsonb_build_object('ledger_account_id',v_card_account.hold_ledger_account_id,'side','DEBIT','amount_minor',v_auth.amount_minor),
      jsonb_build_object('ledger_account_id',v_card_account.available_ledger_account_id,'side','CREDIT','amount_minor',v_auth.amount_minor)
    ),'CARD_AUTHORIZATION',p_authorization_id::text
  );
  insert into public.midad_card_authorization_events(authorization_id,event_type,idempotency_key,amount_minor,journal_id)
  values(p_authorization_id,'REVERSAL',p_idempotency_key,v_auth.amount_minor,v_journal.journal_id) returning id into v_event_id;
  update public.midad_card_authorizations set status='REVERSED' where id=p_authorization_id;
  event_id:=v_event_id;journal_id:=v_journal.journal_id;event_type:='REVERSAL';created:=true;return next;
end;
$function$;

create or replace function public.midad_card_expire_authorization(p_authorization_id uuid,p_idempotency_key text)
returns table(event_id uuid,journal_id uuid,event_type text,created boolean)
language plpgsql security definer set search_path = ''
as $function$
declare v_auth record;v_event record;v_card_account record;v_journal record;v_event_id uuid;
begin
  if p_authorization_id is null or p_idempotency_key is null or length(trim(p_idempotency_key))<8 or length(p_idempotency_key)>180 then
    raise exception using errcode='22023',message='MIDAD_CARD_INVALID_EXPIRY_REQUEST';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key,0));
  select e.* into v_event from public.midad_card_authorization_events e where e.idempotency_key=p_idempotency_key;
  if found then
    if v_event.authorization_id<>p_authorization_id or v_event.event_type<>'EXPIRY' then raise exception using errcode='23505',message='MIDAD_CARD_IDEMPOTENCY_KEY_REUSE_CONFLICT'; end if;
    event_id:=v_event.id;journal_id:=v_event.journal_id;event_type:=v_event.event_type;created:=false;return next;return;
  end if;
  select a.* into v_auth from public.midad_card_authorizations a where a.id=p_authorization_id for update;
  if not found then raise exception using errcode='P0002',message='MIDAD_CARD_AUTHORIZATION_NOT_FOUND'; end if;
  if v_auth.status<>'AUTHORIZED' or v_auth.expires_at is null or v_auth.expires_at>now() then raise exception using errcode='23514',message='MIDAD_CARD_AUTHORIZATION_NOT_EXPIRED'; end if;
  select ca.* into v_card_account from public.midad_cards c join public.midad_card_accounts ca on ca.id=c.card_account_id where c.id=v_auth.card_id for update of ca;
  select * into v_journal from public.midad_card_post_journal(
    'expire:'||p_idempotency_key,'PREPAID_AUTH_RELEASE','PREPAID',v_auth.currency,
    jsonb_build_array(
      jsonb_build_object('ledger_account_id',v_card_account.hold_ledger_account_id,'side','DEBIT','amount_minor',v_auth.amount_minor),
      jsonb_build_object('ledger_account_id',v_card_account.available_ledger_account_id,'side','CREDIT','amount_minor',v_auth.amount_minor)
    ),'CARD_AUTHORIZATION',p_authorization_id::text
  );
  insert into public.midad_card_authorization_events(authorization_id,event_type,idempotency_key,amount_minor,journal_id)
  values(p_authorization_id,'EXPIRY',p_idempotency_key,v_auth.amount_minor,v_journal.journal_id) returning id into v_event_id;
  update public.midad_card_authorizations set status='EXPIRED' where id=p_authorization_id;
  event_id:=v_event_id;journal_id:=v_journal.journal_id;event_type:='EXPIRY';created:=true;return next;
end;
$function$;

alter table public.midad_card_authorization_events enable row level security;
alter table public.midad_card_authorization_events force row level security;
revoke all on table public.midad_card_authorization_events from public,anon,authenticated,service_role;
revoke insert,update,delete on table public.midad_card_authorizations from service_role;
grant select on table public.midad_card_authorization_events,public.midad_card_authorizations to service_role;

revoke all on function public.midad_card_guard_authorization_status() from public,anon,authenticated;
revoke all on function public.midad_card_authorize_prepaid(uuid,text,bigint,text,text,text,text,text,timestamptz) from public,anon,authenticated;
revoke all on function public.midad_card_capture_authorization(uuid,text) from public,anon,authenticated;
revoke all on function public.midad_card_reverse_authorization(uuid,text) from public,anon,authenticated;
revoke all on function public.midad_card_expire_authorization(uuid,text) from public,anon,authenticated;
grant execute on function public.midad_card_authorize_prepaid(uuid,text,bigint,text,text,text,text,text,timestamptz) to service_role;
grant execute on function public.midad_card_capture_authorization(uuid,text) to service_role;
grant execute on function public.midad_card_reverse_authorization(uuid,text) to service_role;
grant execute on function public.midad_card_expire_authorization(uuid,text) to service_role;

commit;