-- RECOVERED FROM: supabase_migrations.schema_migrations.statements[1] on project btkxsrqjgriaafzsacei
-- Provenance: exact SQL statement text recorded by Supabase for the applied migration.
-- This is a ledger-based recovery, not a byte-for-byte recovery of the original Git file.
-- Do not re-apply to the production project; validate on a disposable database first.

create or replace function midad_ops.record_readiness_run(
  p_task_id uuid,
  p_scheduled_for timestamptz,
  p_idempotency_key text,
  p_result jsonb,
  p_status text default 'succeeded'
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_run_id uuid;
begin
  if p_status not in ('succeeded', 'failed', 'skipped') then
    raise exception 'invalid readiness run status';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 or length(p_idempotency_key) > 200 then
    raise exception 'invalid idempotency key';
  end if;
  if p_result is null or jsonb_typeof(p_result) <> 'object' then
    raise exception 'result must be a JSON object';
  end if;

  insert into midad_ops.task_runs (
    task_id, idempotency_key, scheduled_for, started_at, completed_at,
    status, attempt, result
  )
  values (
    p_task_id, p_idempotency_key, coalesce(p_scheduled_for, now()), now(), now(),
    p_status, 1, p_result
  )
  on conflict (idempotency_key) do update
    set completed_at = excluded.completed_at,
        status = excluded.status,
        result = excluded.result
  returning id into v_run_id;

  return v_run_id;
end;
$$;

revoke all on function midad_ops.record_readiness_run(uuid, timestamptz, text, jsonb, text) from public;
revoke all on function midad_ops.record_readiness_run(uuid, timestamptz, text, jsonb, text) from anon;
revoke all on function midad_ops.record_readiness_run(uuid, timestamptz, text, jsonb, text) from authenticated;
grant execute on function midad_ops.record_readiness_run(uuid, timestamptz, text, jsonb, text) to service_role;
