begin;

-- Enforce the ACTIVE-card invariant on every write path, not only INSERT.
-- This covers PENDING_ISSUANCE -> ACTIVE, FROZEN -> ACTIVE, direct ACTIVE
-- inserts, and updates that clear provider proof or change the backing account.
create or replace function public.midad_card_active_insert_guard()
returns trigger language plpgsql set search_path = ''
as $function$
declare v_account_status text;
begin
  if new.status = 'ACTIVE' then
    if new.provider_state_verified_at is null
       or nullif(trim(new.provider_event_ref), '') is null then
      raise exception using errcode = '23514',
        message = 'MIDAD_CARD_ISSUER_CONFIRMATION_REQUIRED';
    end if;

    select a.status into v_account_status
    from public.midad_card_accounts a
    where a.id = new.card_account_id;

    if v_account_status is distinct from 'ACTIVE' then
      raise exception using errcode = '23514',
        message = 'MIDAD_CARD_ACCOUNT_NOT_ACTIVE';
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists midad_card_active_insert_guard on public.midad_cards;
create trigger midad_card_active_insert_guard
before insert or update on public.midad_cards
for each row execute function public.midad_card_active_insert_guard();

revoke all on function public.midad_card_active_insert_guard()
from public, anon, authenticated;

commit;
