begin;

-- Defense in depth: an approved authorization cannot bypass card expiry checks,
-- even when a caller explicitly supplies a NULL occurred_at argument.
create or replace function public.midad_card_authorization_insert_guard()
returns trigger language plpgsql set search_path = ''
as $function$
declare v_expiry_month smallint;v_expiry_year smallint;v_expiry_end date;
begin
  if new.decision='APPROVE' then
    if new.status<>'AUTHORIZED' or new.expires_at is null or new.expires_at<=new.occurred_at then
      raise exception using errcode='23514',message='MIDAD_CARD_INVALID_APPROVED_AUTHORIZATION_STATE';
    end if;
    select c.expiry_month,c.expiry_year into v_expiry_month,v_expiry_year
    from public.midad_cards c where c.id=new.card_id and c.status='ACTIVE';
    if not found or v_expiry_month is null or v_expiry_year is null then
      raise exception using errcode='23514',message='MIDAD_CARD_ACTIVE_CARD_EXPIRY_REQUIRED';
    end if;
    v_expiry_end:=(make_date(v_expiry_year::integer,v_expiry_month::integer,1)+interval '1 month'-interval '1 day')::date;
    if new.occurred_at::date>v_expiry_end then
      raise exception using errcode='23514',message='MIDAD_CARD_EXPIRED_AT_AUTHORIZATION';
    end if;
  elsif new.decision='DECLINE' and new.status<>'DECLINED' then
    raise exception using errcode='23514',message='MIDAD_CARD_INVALID_DECLINED_AUTHORIZATION_STATE';
  end if;
  return new;
end;
$function$;
create trigger midad_card_authorization_insert_guard before insert on public.midad_card_authorizations
for each row execute function public.midad_card_authorization_insert_guard();

create or replace function public.midad_card_active_insert_guard()
returns trigger language plpgsql set search_path = ''
as $function$
declare v_account_status text;
begin
  if new.status='ACTIVE' then
    if new.provider_state_verified_at is null or nullif(trim(new.provider_event_ref),'') is null then
      raise exception using errcode='23514',message='MIDAD_CARD_ISSUER_CONFIRMATION_REQUIRED';
    end if;
    select a.status into v_account_status from public.midad_card_accounts a where a.id=new.card_account_id;
    if v_account_status is distinct from 'ACTIVE' then
      raise exception using errcode='23514',message='MIDAD_CARD_ACCOUNT_NOT_ACTIVE';
    end if;
  end if;
  return new;
end;
$function$;
create trigger midad_card_active_insert_guard before insert on public.midad_cards
for each row execute function public.midad_card_active_insert_guard();

revoke all on function public.midad_card_authorization_insert_guard() from public,anon,authenticated;
revoke all on function public.midad_card_active_insert_guard() from public,anon,authenticated;
commit;