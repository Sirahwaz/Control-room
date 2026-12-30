-- Add an audited resume transition for held fulfillment jobs.
create or replace function public.midad_admin_transition_fulfillment(
  p_job_id uuid,
  p_action text,
  p_actor_user_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_job public.midad_fulfillment_jobs%rowtype;
  v_from text;
  v_to text;
  v_event text;
begin
  if p_actor_user_id is null or p_action not in ('start','deliver','hold','resume') then
    return jsonb_build_object('ok',false,'error','invalid_action');
  end if;
  if p_note is not null and char_length(p_note) > 2000 then
    return jsonb_build_object('ok',false,'error','invalid_note');
  end if;

  select * into v_job
  from public.midad_fulfillment_jobs
  where id = p_job_id
  for update;

  if not found then
    return jsonb_build_object('ok',false,'error','job_not_found');
  end if;

  v_from := v_job.status;
  if p_action = 'start' and v_from = 'READY_FOR_REVIEW' then
    v_to := 'IN_PROGRESS'; v_event := 'STARTED';
  elsif p_action = 'deliver' and v_from = 'IN_PROGRESS'
        and p_note is not null and char_length(trim(p_note)) >= 8 then
    v_to := 'DELIVERED'; v_event := 'DELIVERED';
  elsif p_action = 'hold' and v_from in ('READY_FOR_REVIEW','IN_PROGRESS')
        and p_note is not null and char_length(trim(p_note)) >= 8 then
    v_to := 'ON_HOLD'; v_event := 'PUT_ON_HOLD';
  elsif p_action = 'resume' and v_from = 'ON_HOLD'
        and p_note is not null and char_length(trim(p_note)) >= 8 then
    v_to := 'IN_PROGRESS'; v_event := 'RESUMED';
  else
    return jsonb_build_object('ok',false,'error','invalid_state_transition','current_status',v_from);
  end if;

  update public.midad_fulfillment_jobs
  set status = v_to,
      delivery_reference = case when p_action='deliver' then trim(p_note) else delivery_reference end,
      updated_at = now()
  where id = p_job_id;

  insert into public.midad_fulfillment_events(job_id,actor_user_id,event_type,from_status,to_status,note)
  values (p_job_id,p_actor_user_id,v_event,v_from,v_to,trim(p_note));

  return jsonb_build_object('ok',true,'job_id',p_job_id,'from_status',v_from,'status',v_to);
end;
$function$;

revoke all on function public.midad_admin_transition_fulfillment(uuid,text,uuid,text) from public, anon, authenticated;
grant execute on function public.midad_admin_transition_fulfillment(uuid,text,uuid,text) to service_role;
