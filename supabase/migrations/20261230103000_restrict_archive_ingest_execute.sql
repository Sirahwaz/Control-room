begin;

revoke all on function public.midad_archive_ingest(
  text, uuid, text, text, text, integer, integer,
  text, text, text, text, text
) from public;

revoke all on function public.midad_archive_ingest(
  text, uuid, text, text, text, integer, integer,
  text, text, text, text, text
) from anon, authenticated;

grant execute on function public.midad_archive_ingest(
  text, uuid, text, text, text, integer, integer,
  text, text, text, text, text
) to service_role;

comment on function public.midad_archive_ingest(
  text, uuid, text, text, text, integer, integer,
  text, text, text, text, text
) is 'Internal archive ingest RPC. Execute is restricted to service_role; request token validation remains enforced in the function body.';

commit;
