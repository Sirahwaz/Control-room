create or replace function public.midad_card_customer_snapshot(
  p_owner_user_id uuid,
  p_activity_limit integer default 20
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_accounts jsonb;
  v_activity jsonb;
begin
  if p_owner_user_id is null then
    raise exception using errcode = '22023', message = 'MIDAD_CARD_CUSTOMER_OWNER_REQUIRED';
  end if;

  if p_activity_limit is null or p_activity_limit < 1 or p_activity_limit > 50 then
    raise exception using errcode = '22023', message = 'MIDAD_CARD_CUSTOMER_ACTIVITY_LIMIT_INVALID';
  end if;

  -- Fail closed if an account's ledger references are not owned by the same
  -- customer or do not match the expected prepaid liability account classes.
  if exists (
    select 1
    from public.midad_card_accounts a
    where a.owner_user_id = p_owner_user_id
      and a.funding_model = 'PREPAID'
      and (
        not exists (
          select 1 from public.midad_card_ledger_accounts la
          where la.id = a.available_ledger_account_id
            and la.owner_user_id = a.owner_user_id
            and la.account_code = 'PREPAID_AVAILABLE'
            and la.funding_model = a.funding_model
            and la.currency = a.currency
            and la.status = 'ACTIVE'
        )
        or not exists (
          select 1 from public.midad_card_ledger_accounts lh
          where lh.id = a.hold_ledger_account_id
            and lh.owner_user_id = a.owner_user_id
            and lh.account_code = 'PREPAID_AUTH_HOLD'
            and lh.funding_model = a.funding_model
            and lh.currency = a.currency
            and lh.status = 'ACTIVE'
        )
      )
  ) then
    raise exception using errcode = '23514', message = 'MIDAD_CARD_CUSTOMER_LEDGER_OWNERSHIP_MISMATCH';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'funding_model', a.funding_model,
        'currency', a.currency,
        'status', a.status,
        'created_at', a.created_at,
        'available_balance_minor', (
          select coalesce(sum(
            case when e.side = 'CREDIT' then e.amount_minor else -e.amount_minor end
          ), 0)::text
          from public.midad_card_ledger_entries e
          where e.ledger_account_id = a.available_ledger_account_id
            and e.currency = a.currency
        ),
        'held_balance_minor', (
          select coalesce(sum(
            case when e.side = 'CREDIT' then e.amount_minor else -e.amount_minor end
          ), 0)::text
          from public.midad_card_ledger_entries e
          where e.ledger_account_id = a.hold_ledger_account_id
            and e.currency = a.currency
        ),
        'cards', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', c.id,
              'status', c.status,
              'expiry_month', c.expiry_month,
              'expiry_year', c.expiry_year,
              'created_at', c.created_at
            )
            order by c.created_at desc
          )
          from public.midad_cards c
          where c.card_account_id = a.id
        ), '[]'::jsonb)
      )
      order by a.created_at desc
    ),
    '[]'::jsonb
  )
  into v_accounts
  from public.midad_card_accounts a
  where a.owner_user_id = p_owner_user_id
    and a.funding_model = 'PREPAID';

  select coalesce(
    jsonb_agg(to_jsonb(x) order by x.occurred_at desc),
    '[]'::jsonb
  )
  into v_activity
  from (
    select
      au.id,
      au.card_id,
      au.amount_minor::text as amount_minor,
      au.currency,
      au.decision,
      au.status,
      au.merchant_ref,
      au.merchant_category_code,
      au.reason_code,
      au.occurred_at
    from public.midad_card_authorizations au
    join public.midad_cards c on c.id = au.card_id
    join public.midad_card_accounts a on a.id = c.card_account_id
    where a.owner_user_id = p_owner_user_id
      and a.funding_model = 'PREPAID'
    order by au.occurred_at desc
    limit p_activity_limit
  ) x;

  return jsonb_build_object(
    'accounts', v_accounts,
    'activity', v_activity
  );
end;
$function$;

revoke all on function public.midad_card_customer_snapshot(uuid, integer) from public, anon, authenticated;
grant execute on function public.midad_card_customer_snapshot(uuid, integer) to service_role;
