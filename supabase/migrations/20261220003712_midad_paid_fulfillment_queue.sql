-- RECOVERED FROM: supabase_migrations.schema_migrations.statements[1] on project btkxsrqjgriaafzsacei
-- Provenance: exact SQL statement text recorded by Supabase for the applied migration.
-- This is a ledger-based recovery, not a byte-for-byte recovery of the original Git file.
-- Do not re-apply to the production project; validate on a disposable database first.

create table if not exists public.midad_fulfillment_jobs (
  id uuid primary key default gen_random_uuid(),
  payment_intent_id uuid not null unique references public.midad_payment_intents(id) on delete restrict,
  receipt_id uuid not null references public.midad_wallet_receipts(id) on delete restrict,
  product_code text,
  status text not null default 'NEEDS_CLASSIFICATION'
    check (status in ('NEEDS_CLASSIFICATION','AWAITING_CUSTOMER_INPUT','READY_FOR_REVIEW','IN_PROGRESS','DELIVERED','ON_HOLD')),
  paid_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  delivery_reference text,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists midad_fulfillment_jobs_status_created_idx
  on public.midad_fulfillment_jobs(status, created_at);

alter table public.midad_fulfillment_jobs enable row level security;
revoke all on table public.midad_fulfillment_jobs from anon, authenticated;
grant all on table public.midad_fulfillment_jobs to service_role;

create or replace function public.midad_enqueue_paid_fulfillment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'PAID' and old.status is distinct from 'PAID' and new.receipt_id is not null then
    insert into public.midad_fulfillment_jobs (
      payment_intent_id, receipt_id, product_code, status, paid_at, metadata
    )
    values (
      new.id,
      new.receipt_id,
      nullif(new.metadata->>'product_code',''),
      case
        when new.metadata->>'product_code' = 'single-path-checkout-diagnostic-v1'
          then 'AWAITING_CUSTOMER_INPUT'
        else 'NEEDS_CLASSIFICATION'
      end,
      coalesce(new.paid_at, now()),
      jsonb_build_object('enqueue_source','payment_intent_paid_transition')
    )
    on conflict (payment_intent_id) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.midad_enqueue_paid_fulfillment() from public, anon, authenticated;

drop trigger if exists midad_payment_paid_enqueue_fulfillment on public.midad_payment_intents;
create trigger midad_payment_paid_enqueue_fulfillment
after update of status on public.midad_payment_intents
for each row
when (new.status = 'PAID' and old.status is distinct from 'PAID')
execute function public.midad_enqueue_paid_fulfillment();
