-- RECOVERED FROM: supabase_migrations.schema_migrations.statements[1] on project btkxsrqjgriaafzsacei
-- Provenance: exact SQL statement text recorded by Supabase for the applied migration.
-- This is a ledger-based recovery, not a byte-for-byte recovery of the original Git file.
-- Do not re-apply to the production project; validate on a disposable database first.

create or replace function midad_ops.dispatch_due_tasks()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, midad_ops, public
as $$
declare
  t record;
  v_run_id uuid;
  v_scheduled_for timestamptz;
  v_idempotency_key text;
  v_result jsonb;
  v_executed integer := 0;
  v_skipped integer := 0;
  v_failed integer := 0;
  v_handler text;
begin
  for t in
    select id, task_key, title, timezone, schedule_cron, metadata, next_run_at
    from midad_ops.tasks
    where status = 'active'
      and next_run_at is not null
      and next_run_at <= now()
    order by next_run_at
    for update skip locked
  loop
    v_scheduled_for := t.next_run_at;
    v_idempotency_key := 'midad-task:' || t.id::text || ':' ||
      to_char(v_scheduled_for at time zone coalesce(nullif(t.timezone,''),'UTC'), 'YYYY-MM-DD"T"HH24:MI:SS');
    insert into midad_ops.task_runs(task_id,idempotency_key,scheduled_for,status,attempt,started_at)
    values(t.id,v_idempotency_key,v_scheduled_for,'running',1,now())
    on conflict(idempotency_key) do nothing
    returning id into v_run_id;

    if v_run_id is null then
      v_skipped := v_skipped + 1;
      update midad_ops.tasks
      set next_run_at = now() + interval '1 day', updated_at = now()
      where id = t.id;
      continue;
    end if;

    v_handler := t.metadata->>'handler';
    begin
      if v_handler = 'system.health_check' then
        select jsonb_build_object(
          'handler', v_handler,
          'checked_at', now(),
          'database', current_database(),
          'database_size_bytes', pg_database_size(current_database()),
          'registry_tasks', (select count(*) from midad_ops.tasks),
          'registry_runs', (select count(*) from midad_ops.task_runs),
          'active_tasks', (select count(*) from midad_ops.tasks where status='active'),
          'status', 'healthy'
        ) into v_result;
      else
        raise exception 'unsupported_handler: %', coalesce(v_handler,'(missing)');
      end if;

      update midad_ops.task_runs
      set status='succeeded', completed_at=now(), result=v_result, error=null
      where id=v_run_id;

      update midad_ops.tasks
      set last_run_at=now(),
          next_run_at=((date_trunc('day', now() at time zone coalesce(nullif(t.timezone,''),'UTC'))
            + interval '1 day' + time '16:00') at time zone coalesce(nullif(t.timezone,''),'UTC')),
          updated_at=now()
      where id=t.id;

      v_executed := v_executed + 1;
    exception when others then
      update midad_ops.task_runs
      set status='failed', completed_at=now(), error=left(sqlerrm,1000),
          result=jsonb_build_object('handler',v_handler,'status','failed')
      where id=v_run_id;
      update midad_ops.tasks set last_run_at=now(), status='paused', updated_at=now() where id=t.id;
      v_failed := v_failed + 1;
    end;
    v_run_id := null;
  end loop;

  return jsonb_build_object('executed',v_executed,'skipped',v_skipped,'failed',v_failed,'checked_at',now());
end;
$$;

revoke all on function midad_ops.dispatch_due_tasks() from public, anon, authenticated;
grant execute on function midad_ops.dispatch_due_tasks() to service_role;

insert into midad_ops.tasks
  (task_key,title,instructions,schedule_cron,timezone,status,execution_target,notification_policy,max_attempts,next_run_at,metadata)
values
  ('midad-core-health-check-daily',
   'فحص صحة MIDAD Core يومياً',
   'نفّذ فحصاً read-only لصحة قاعدة بيانات MIDAD Core وسجل حجم قاعدة البيانات وعدد المهام والتشغيلات والمهام النشطة. لا تعدّل بيانات الأعمال ولا تنفذ إجراءات مالية أو تغييرات بنيوية.',
   '*/5 * * * *',
   'Asia/Tehran',
   'active',
   'postgres_dispatcher',
   'on_failure',
   1,
   now(),
   jsonb_build_object('handler','system.health_check','safety_mode','read_only','created_for','task-runtime-smoke-test'))
on conflict(task_key) do update set
  title=excluded.title,
  instructions=excluded.instructions,
  schedule_cron=excluded.schedule_cron,
  timezone=excluded.timezone,
  status='active',
  execution_target='postgres_dispatcher',
  notification_policy='on_failure',
  max_attempts=1,
  next_run_at=coalesce(midad_ops.tasks.next_run_at,now()),
  metadata=excluded.metadata,
  updated_at=now();

select cron.schedule(
  'midad-task-dispatcher',
  '*/5 * * * *',
  $$select midad_ops.dispatch_due_tasks();$$
);
