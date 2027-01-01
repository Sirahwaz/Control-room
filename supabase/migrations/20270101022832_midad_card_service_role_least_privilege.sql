begin;
-- Remove inherited default privileges, then grant only the exact service-role surface.
revoke all on table
  public.midad_card_programs,
  public.midad_card_ledger_accounts,
  public.midad_card_accounts,
  public.midad_cards,
  public.midad_card_authorizations,
  public.midad_card_ledger_journals,
  public.midad_card_ledger_entries,
  public.midad_card_provider_events
from service_role;

grant select, insert, update on table
  public.midad_card_programs,
  public.midad_cards,
  public.midad_card_authorizations,
  public.midad_card_provider_events
to service_role;

grant select on table
  public.midad_card_ledger_accounts,
  public.midad_card_accounts,
  public.midad_card_ledger_journals,
  public.midad_card_ledger_entries
to service_role;
commit;