begin;

create or replace function public.midad_card_guard_account_integrity()
returns trigger language plpgsql set search_path = ''
as $function$
declare v_available record;v_hold record;v_program record;
begin
  select a.owner_user_id,a.account_code,a.funding_model,a.currency,a.status into v_available
  from public.midad_card_ledger_accounts a where a.id=new.available_ledger_account_id;
  select a.owner_user_id,a.account_code,a.funding_model,a.currency,a.status into v_hold
  from public.midad_card_ledger_accounts a where a.id=new.hold_ledger_account_id;
  if v_available.owner_user_id is distinct from new.owner_user_id or v_available.account_code<>'PREPAID_AVAILABLE'
     or v_available.funding_model<>new.funding_model or v_available.currency<>new.currency or v_available.status<>'ACTIVE' then
    raise exception using errcode='23514',message='MIDAD_CARD_AVAILABLE_LEDGER_ACCOUNT_MISMATCH';
  end if;
  if v_hold.owner_user_id is distinct from new.owner_user_id or v_hold.account_code<>'PREPAID_AUTH_HOLD'
     or v_hold.funding_model<>new.funding_model or v_hold.currency<>new.currency or v_hold.status<>'ACTIVE' then
    raise exception using errcode='23514',message='MIDAD_CARD_HOLD_LEDGER_ACCOUNT_MISMATCH';
  end if;
  if new.funding_model='CREDIT' and new.program_id is null then
    raise exception using errcode='23514',message='MIDAD_CARD_CREDIT_REQUIRES_VERIFIED_ISSUER_PROGRAM';
  end if;
  if new.program_id is not null then
    select p.issuer_status,p.status,p.supports_prepaid,p.supports_credit into v_program
    from public.midad_card_programs p where p.id=new.program_id;
    if not found or v_program.issuer_status<>'VERIFIED' or v_program.status<>'ACTIVE' then
      raise exception using errcode='23514',message='MIDAD_CARD_ISSUER_PROGRAM_NOT_VERIFIED_ACTIVE';
    end if;
    if new.funding_model='PREPAID' and not v_program.supports_prepaid then
      raise exception using errcode='23514',message='MIDAD_CARD_PROGRAM_DOES_NOT_SUPPORT_PREPAID';
    end if;
    if new.funding_model='CREDIT' and not v_program.supports_credit then
      raise exception using errcode='23514',message='MIDAD_CARD_PROGRAM_DOES_NOT_SUPPORT_CREDIT';
    end if;
  end if;
  return new;
end;
$function$;
commit;