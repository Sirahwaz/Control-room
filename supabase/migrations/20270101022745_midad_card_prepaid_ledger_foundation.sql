begin;

create table public.midad_card_programs (
  id uuid primary key default gen_random_uuid(),
  provider_code text not null check (provider_code ~ '^[a-z0-9_]{2,48}$'),
  program_code text not null check (length(program_code) between 2 and 120),
  display_name text not null check (length(display_name) between 2 and 160),
  legal_entity_country text check (legal_entity_country is null or legal_entity_country ~ '^[A-Z]{2}$'),
  issuer_status text not null default 'UNVERIFIED' check (issuer_status in ('UNVERIFIED','VERIFICATION_PENDING','VERIFIED','REJECTED')),
  status text not null default 'DRAFT' check (status in ('DRAFT','PENDING','ACTIVE','SUSPENDED','TERMINATED')),
  supports_prepaid boolean not null default false,
  supports_credit boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider_code, program_code),
  check (not supports_credit or (issuer_status = 'VERIFIED' and status = 'ACTIVE'))
);

create table public.midad_card_ledger_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete restrict,
  account_code text not null check (account_code ~ '^[A-Z0-9_]{2,64}$'),
  account_class text not null check (account_class in ('ASSET','LIABILITY','EQUITY','REVENUE','EXPENSE')),
  funding_model text not null check (funding_model in ('PREPAID','CREDIT','SYSTEM')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'ACTIVE' check (status in ('ACTIVE','CLOSED')),
  created_at timestamptz not null default now(),
  check ((funding_model = 'SYSTEM' and owner_user_id is null) or (funding_model in ('PREPAID','CREDIT') and owner_user_id is not null))
);
create unique index midad_card_ledger_accounts_owner_uq on public.midad_card_ledger_accounts(owner_user_id, account_code, funding_model, currency) where owner_user_id is not null;
create unique index midad_card_ledger_accounts_system_uq on public.midad_card_ledger_accounts(account_code, funding_model, currency) where owner_user_id is null;

create table public.midad_card_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  program_id uuid references public.midad_card_programs(id) on delete restrict,
  funding_model text not null check (funding_model in ('PREPAID','CREDIT')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'PENDING_FUNDING' check (status in ('PENDING_FUNDING','ACTIVE','SUSPENDED','CLOSED')),
  available_ledger_account_id uuid not null references public.midad_card_ledger_accounts(id) on delete restrict,
  hold_ledger_account_id uuid not null references public.midad_card_ledger_accounts(id) on delete restrict,
  provider_account_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_user_id, funding_model, currency),
  check (funding_model <> 'CREDIT' or program_id is not null),
  check (available_ledger_account_id <> hold_ledger_account_id)
);

create table public.midad_cards (
  id uuid primary key default gen_random_uuid(),
  card_account_id uuid not null references public.midad_card_accounts(id) on delete restrict,
  provider_code text not null check (provider_code ~ '^[a-z0-9_]{2,48}$'),
  provider_card_ref text not null check (length(provider_card_ref) between 1 and 200),
  status text not null default 'PENDING_ISSUANCE' check (status in ('PENDING_ISSUANCE','ACTIVE','FROZEN','DECLINED','CLOSED')),
  expiry_month smallint check (expiry_month between 1 and 12),
  expiry_year smallint check (expiry_year between 2027 and 2200),
  provider_state_verified_at timestamptz,
  provider_event_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider_code, provider_card_ref)
);

create table public.midad_card_authorizations (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.midad_cards(id) on delete restrict,
  provider_code text not null check (provider_code ~ '^[a-z0-9_]{2,48}$'),
  provider_authorization_ref text,
  idempotency_key text not null unique check (length(idempotency_key) between 8 and 200),
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  decision text not null check (decision in ('APPROVE','DECLINE')),
  status text not null check (status in ('AUTHORIZED','DECLINED','CAPTURED','REVERSED','EXPIRED')),
  merchant_ref text,
  merchant_category_code text check (merchant_category_code is null or merchant_category_code ~ '^[0-9]{4}$'),
  reason_code text,
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (provider_code, provider_authorization_ref)
);

create table public.midad_card_ledger_journals (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique check (length(idempotency_key) between 8 and 200),
  event_type text not null check (event_type in ('PREPAID_FUNDING','PREPAID_AUTH_HOLD','PREPAID_AUTH_RELEASE','PREPAID_CAPTURE','CREDIT_DRAW','CREDIT_REPAYMENT','REVERSAL','FEE','ADJUSTMENT')),
  funding_model text not null check (funding_model in ('PREPAID','CREDIT')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  source_type text check (source_type is null or length(source_type) <= 64),
  source_ref text check (source_ref is null or length(source_ref) <= 200),
  created_at timestamptz not null default now()
);

create table public.midad_card_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references public.midad_card_ledger_journals(id) on delete restrict,
  ledger_account_id uuid not null references public.midad_card_ledger_accounts(id) on delete restrict,
  side text not null check (side in ('DEBIT','CREDIT')),
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  unique (journal_id, ledger_account_id, side)
);

create table public.midad_card_provider_events (
  id uuid primary key default gen_random_uuid(),
  provider_code text not null check (provider_code ~ '^[a-z0-9_]{2,48}$'),
  external_event_ref text not null check (length(external_event_ref) between 1 and 200),
  event_type text not null check (length(event_type) between 1 and 120),
  payload_sha256 text not null check (payload_sha256 ~ '^[0-9a-f]{64}$'),
  signature_verified boolean not null default false,
  processing_status text not null default 'RECEIVED' check (processing_status in ('RECEIVED','VERIFIED','PROCESSED','REJECTED','RETRY')),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider_code, external_event_ref)
);

create index midad_card_accounts_owner_idx on public.midad_card_accounts(owner_user_id, status);
create index midad_cards_account_idx on public.midad_cards(card_account_id, status);
create index midad_card_authorizations_card_time_idx on public.midad_card_authorizations(card_id, occurred_at desc);
create index midad_card_ledger_entries_account_time_idx on public.midad_card_ledger_entries(ledger_account_id, created_at desc);

create or replace function public.midad_card_reject_ledger_mutation()
returns trigger language plpgsql set search_path = ''
as $function$
begin
  raise exception using errcode = '55000', message = 'MIDAD_CARD_LEDGER_APPEND_ONLY';
end;
$function$;
create trigger midad_card_ledger_journals_append_only before update or delete on public.midad_card_ledger_journals
for each row execute function public.midad_card_reject_ledger_mutation();
create trigger midad_card_ledger_entries_append_only before update or delete on public.midad_card_ledger_entries
for each row execute function public.midad_card_reject_ledger_mutation();

create or replace function public.midad_card_guard_lifecycle()
returns trigger language plpgsql set search_path = ''
as $function$
begin
  if new.status is distinct from old.status then
    if not ((old.status='PENDING_ISSUANCE' and new.status in ('ACTIVE','DECLINED','CLOSED'))
      or (old.status='ACTIVE' and new.status in ('FROZEN','CLOSED'))
      or (old.status='FROZEN' and new.status in ('ACTIVE','CLOSED'))
      or (old.status='DECLINED' and new.status='CLOSED')) then
      raise exception using errcode='23514', message='MIDAD_CARD_INVALID_LIFECYCLE_TRANSITION';
    end if;
    if new.status='ACTIVE' and (new.provider_state_verified_at is null or nullif(trim(new.provider_event_ref),'') is null) then
      raise exception using errcode='23514', message='MIDAD_CARD_ISSUER_CONFIRMATION_REQUIRED';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$function$;
create trigger midad_cards_lifecycle_guard before update on public.midad_cards
for each row execute function public.midad_card_guard_lifecycle();

create or replace function public.midad_card_guard_account_integrity()
returns trigger language plpgsql set search_path = ''
as $function$
declare v_available record; v_hold record; v_program record;
begin
  select a.owner_user_id,a.account_code,a.funding_model,a.currency,a.status into v_available
  from public.midad_card_ledger_accounts a where a.id=new.available_ledger_account_id;
  select a.owner_user_id,a.account_code,a.funding_model,a.currency,a.status into v_hold
  from public.midad_card_ledger_accounts a where a.id=new.hold_ledger_account_id;
  if v_available.owner_user_id is distinct from new.owner_user_id or v_available.account_code<>'PREPAID_AVAILABLE'
    or v_available.funding_model<>new.funding_model or v_available.currency<>new.currency or v_available.status<>'ACTIVE' then
    raise exception using errcode='23514', message='MIDAD_CARD_AVAILABLE_LEDGER_ACCOUNT_MISMATCH';
  end if;
  if v_hold.owner_user_id is distinct from new.owner_user_id or v_hold.account_code<>'PREPAID_AUTH_HOLD'
    or v_hold.funding_model<>new.funding_model or v_hold.currency<>new.currency or v_hold.status<>'ACTIVE' then
    raise exception using errcode='23514', message='MIDAD_CARD_HOLD_LEDGER_ACCOUNT_MISMATCH';
  end if;
  if new.funding_model='CREDIT' then
    select p.issuer_status,p.status,p.supports_credit into v_program
    from public.midad_card_programs p where p.id=new.program_id;
    if not found or v_program.issuer_status<>'VERIFIED' or v_program.status<>'ACTIVE' or not v_program.supports_credit then
      raise exception using errcode='23514', message='MIDAD_CARD_CREDIT_REQUIRES_VERIFIED_ISSUER_PROGRAM';
    end if;
  end if;
  return new;
end;
$function$;
create trigger midad_card_accounts_integrity_guard before insert or update on public.midad_card_accounts
for each row execute function public.midad_card_guard_account_integrity();

create or replace function public.midad_card_open_prepaid_account(p_owner_user_id uuid,p_currency text default 'EUR')
returns table(card_account_id uuid,available_ledger_account_id uuid,hold_ledger_account_id uuid,account_status text)
language plpgsql security definer set search_path = ''
as $function$
declare v_available_id uuid; v_hold_id uuid; v_account_id uuid;
begin
  if p_owner_user_id is null or p_currency is distinct from 'EUR' then
    raise exception using errcode='22023', message='MIDAD_CARD_PREPAID_EUR_ONLY';
  end if;
  if not exists(select 1 from auth.users u where u.id=p_owner_user_id) then
    raise exception using errcode='22023', message='MIDAD_CARD_OWNER_NOT_FOUND';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner_user_id::text||':PREPAID:'||p_currency,0));
  insert into public.midad_card_ledger_accounts(owner_user_id,account_code,account_class,funding_model,currency)
  values(p_owner_user_id,'PREPAID_AVAILABLE','LIABILITY','PREPAID',p_currency) on conflict do nothing;
  select a.id into v_available_id from public.midad_card_ledger_accounts a
  where a.owner_user_id=p_owner_user_id and a.account_code='PREPAID_AVAILABLE' and a.funding_model='PREPAID' and a.currency=p_currency and a.status='ACTIVE';
  insert into public.midad_card_ledger_accounts(owner_user_id,account_code,account_class,funding_model,currency)
  values(p_owner_user_id,'PREPAID_AUTH_HOLD','LIABILITY','PREPAID',p_currency) on conflict do nothing;
  select a.id into v_hold_id from public.midad_card_ledger_accounts a
  where a.owner_user_id=p_owner_user_id and a.account_code='PREPAID_AUTH_HOLD' and a.funding_model='PREPAID' and a.currency=p_currency and a.status='ACTIVE';
  if v_available_id is null or v_hold_id is null then raise exception using errcode='55000', message='MIDAD_CARD_LEDGER_ACCOUNT_PROVISIONING_FAILED'; end if;
  insert into public.midad_card_ledger_accounts(owner_user_id,account_code,account_class,funding_model,currency)
  values(null,'PREPAID_FUNDING_CLEARING','ASSET','SYSTEM',p_currency),(null,'PREPAID_ISSUER_SETTLEMENT_PAYABLE','LIABILITY','SYSTEM',p_currency)
  on conflict do nothing;
  insert into public.midad_card_accounts(owner_user_id,funding_model,currency,status,available_ledger_account_id,hold_ledger_account_id)
  values(p_owner_user_id,'PREPAID',p_currency,'PENDING_FUNDING',v_available_id,v_hold_id)
  on conflict(owner_user_id,funding_model,currency) do nothing;
  select a.id,a.status into v_account_id,account_status from public.midad_card_accounts a
  where a.owner_user_id=p_owner_user_id and a.funding_model='PREPAID' and a.currency=p_currency;
  card_account_id:=v_account_id; available_ledger_account_id:=v_available_id; hold_ledger_account_id:=v_hold_id;
  return next;
end;
$function$;

create or replace function public.midad_card_post_journal(
  p_idempotency_key text,p_event_type text,p_funding_model text,p_currency text,p_entries jsonb,
  p_source_type text default null,p_source_ref text default null
)
returns table(journal_id uuid,created boolean)
language plpgsql security definer set search_path = ''
as $function$
declare v_item jsonb; v_account_id uuid; v_amount bigint; v_side text; v_account record;
  v_entries jsonb:='[]'::jsonb; v_canonical_entries jsonb; v_existing_entries jsonb;
  v_existing_id uuid; v_journal_id uuid; v_debits numeric:=0; v_credits numeric:=0;
begin
  if p_idempotency_key is null or length(trim(p_idempotency_key))<8 or length(p_idempotency_key)>200 then
    raise exception using errcode='22023',message='MIDAD_CARD_INVALID_IDEMPOTENCY_KEY';
  end if;
  if p_event_type is null or p_event_type not in ('PREPAID_FUNDING','PREPAID_AUTH_HOLD','PREPAID_AUTH_RELEASE','PREPAID_CAPTURE','CREDIT_DRAW','CREDIT_REPAYMENT','REVERSAL','FEE','ADJUSTMENT') then
    raise exception using errcode='22023',message='MIDAD_CARD_INVALID_EVENT_TYPE';
  end if;
  if p_funding_model is null or p_funding_model not in ('PREPAID','CREDIT') then
    raise exception using errcode='22023',message='MIDAD_CARD_INVALID_FUNDING_MODEL';
  end if;
  if p_currency is null or p_currency !~ '^[A-Z]{3}$' then raise exception using errcode='22023',message='MIDAD_CARD_INVALID_CURRENCY'; end if;
  if (left(p_event_type,8)='PREPAID_' and p_funding_model<>'PREPAID') or (left(p_event_type,7)='CREDIT_' and p_funding_model<>'CREDIT') then
    raise exception using errcode='22023',message='MIDAD_CARD_FUNDING_MODEL_EVENT_MISMATCH';
  end if;
  if p_entries is null or jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries)<2 or jsonb_array_length(p_entries)>32 then
    raise exception using errcode='22023',message='MIDAD_CARD_INVALID_JOURNAL_ENTRIES';
  end if;
  for v_item in select value from jsonb_array_elements(p_entries) loop
    if jsonb_typeof(v_item)<>'object' or not(v_item?'ledger_account_id') or not(v_item?'side') or not(v_item?'amount_minor') then
      raise exception using errcode='22023',message='MIDAD_CARD_INVALID_JOURNAL_ENTRY';
    end if;
    begin v_account_id:=(v_item->>'ledger_account_id')::uuid; v_amount:=(v_item->>'amount_minor')::bigint;
    exception when others then raise exception using errcode='22023',message='MIDAD_CARD_INVALID_JOURNAL_ENTRY'; end;
    v_side:=v_item->>'side';
    if v_amount is null or v_amount<=0 or v_side is null or v_side not in ('DEBIT','CREDIT') then
      raise exception using errcode='22023',message='MIDAD_CARD_INVALID_JOURNAL_ENTRY';
    end if;
    select a.id,a.funding_model,a.currency,a.status into v_account from public.midad_card_ledger_accounts a where a.id=v_account_id;
    if not found then raise exception using errcode='23503',message='MIDAD_CARD_LEDGER_ACCOUNT_NOT_FOUND'; end if;
    if v_account.status<>'ACTIVE' then raise exception using errcode='23503',message='MIDAD_CARD_LEDGER_ACCOUNT_NOT_ACTIVE'; end if;
    if v_account.currency<>p_currency then raise exception using errcode='23514',message='MIDAD_CARD_LEDGER_CURRENCY_MISMATCH'; end if;
    if v_account.funding_model not in (p_funding_model,'SYSTEM') then raise exception using errcode='23514',message='MIDAD_CARD_LEDGER_FUNDING_MODEL_MISMATCH'; end if;
    if v_side='DEBIT' then v_debits:=v_debits+v_amount; else v_credits:=v_credits+v_amount; end if;
    v_entries:=v_entries||jsonb_build_array(jsonb_build_object('ledger_account_id',v_account_id::text,'side',v_side,'amount_minor',v_amount));
  end loop;
  if v_debits<>v_credits then raise exception using errcode='23514',message='MIDAD_CARD_UNBALANCED_JOURNAL'; end if;
  if exists(select 1 from jsonb_to_recordset(v_entries) as x(ledger_account_id uuid,side text,amount_minor bigint) group by x.ledger_account_id,x.side having count(*)>1) then
    raise exception using errcode='23514',message='MIDAD_CARD_DUPLICATE_LEDGER_ENTRY';
  end if;
  select jsonb_agg(jsonb_build_object('ledger_account_id',x.ledger_account_id::text,'side',x.side,'amount_minor',x.amount_minor) order by x.ledger_account_id::text,x.side)
  into v_canonical_entries from jsonb_to_recordset(v_entries) as x(ledger_account_id uuid,side text,amount_minor bigint);
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key,0));
  select j.id into v_existing_id from public.midad_card_ledger_journals j where j.idempotency_key=p_idempotency_key;
  if v_existing_id is not null then
    select jsonb_agg(jsonb_build_object('ledger_account_id',e.ledger_account_id::text,'side',e.side,'amount_minor',e.amount_minor) order by e.ledger_account_id::text,e.side)
    into v_existing_entries from public.midad_card_ledger_entries e where e.journal_id=v_existing_id;
    if not exists(select 1 from public.midad_card_ledger_journals j where j.id=v_existing_id and j.event_type=p_event_type
      and j.funding_model=p_funding_model and j.currency=p_currency and j.source_type is not distinct from p_source_type
      and j.source_ref is not distinct from p_source_ref) or v_existing_entries is distinct from v_canonical_entries then
      raise exception using errcode='23505',message='MIDAD_CARD_IDEMPOTENCY_KEY_REUSE_CONFLICT';
    end if;
    journal_id:=v_existing_id; created:=false; return next; return;
  end if;
  insert into public.midad_card_ledger_journals(idempotency_key,event_type,funding_model,currency,source_type,source_ref)
  values(p_idempotency_key,p_event_type,p_funding_model,p_currency,p_source_type,p_source_ref) returning id into v_journal_id;
  insert into public.midad_card_ledger_entries(journal_id,ledger_account_id,side,amount_minor,currency)
  select v_journal_id,x.ledger_account_id,x.side,x.amount_minor,p_currency
  from jsonb_to_recordset(v_entries) as x(ledger_account_id uuid,side text,amount_minor bigint);
  journal_id:=v_journal_id; created:=true; return next;
end;
$function$;

alter table public.midad_card_programs enable row level security; alter table public.midad_card_programs force row level security;
alter table public.midad_card_ledger_accounts enable row level security; alter table public.midad_card_ledger_accounts force row level security;
alter table public.midad_card_accounts enable row level security; alter table public.midad_card_accounts force row level security;
alter table public.midad_cards enable row level security; alter table public.midad_cards force row level security;
alter table public.midad_card_authorizations enable row level security; alter table public.midad_card_authorizations force row level security;
alter table public.midad_card_ledger_journals enable row level security; alter table public.midad_card_ledger_journals force row level security;
alter table public.midad_card_ledger_entries enable row level security; alter table public.midad_card_ledger_entries force row level security;
alter table public.midad_card_provider_events enable row level security; alter table public.midad_card_provider_events force row level security;

revoke all on table public.midad_card_programs,public.midad_card_ledger_accounts,public.midad_card_accounts,public.midad_cards,
  public.midad_card_authorizations,public.midad_card_ledger_journals,public.midad_card_ledger_entries,public.midad_card_provider_events
from public,anon,authenticated;
grant select,insert,update on table public.midad_card_programs,public.midad_cards,public.midad_card_authorizations,public.midad_card_provider_events to service_role;
grant select on table public.midad_card_ledger_accounts,public.midad_card_accounts,public.midad_card_ledger_journals,public.midad_card_ledger_entries to service_role;

revoke all on function public.midad_card_reject_ledger_mutation() from public,anon,authenticated;
revoke all on function public.midad_card_guard_lifecycle() from public,anon,authenticated;
revoke all on function public.midad_card_guard_account_integrity() from public,anon,authenticated;
revoke all on function public.midad_card_open_prepaid_account(uuid,text) from public,anon,authenticated;
revoke all on function public.midad_card_post_journal(text,text,text,text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.midad_card_open_prepaid_account(uuid,text) to service_role;
grant execute on function public.midad_card_post_journal(text,text,text,text,jsonb,text,text) to service_role;

comment on table public.midad_card_accounts is 'MIDAD Card EUR prepaid v1. Opening creates zero-balance ledger accounts; it does not fund or issue a card.';
comment on table public.midad_cards is 'Provider reference only. Never store PAN, CVV, PIN, magnetic-stripe or full track data.';
comment on table public.midad_card_ledger_journals is 'Append-only journal headers; post only through midad_card_post_journal.';
comment on table public.midad_card_ledger_entries is 'Append-only integer minor-unit entries; correct with compensating journals.';
comment on table public.midad_card_provider_events is 'Webhook metadata and payload hash only; no raw payload or cardholder data.';

commit;
