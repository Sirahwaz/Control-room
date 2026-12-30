-- Atomic per-client checkout rate limiting.
-- One row per opaque client hash; no IP address is stored.
create table if not exists public.midad_checkout_rate_limits (
  client_hash text primary key check (client_hash ~ '^[a-f0-9]{64}$'),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 1),
  updated_at timestamptz not null default now()
);

alter table public.midad_checkout_rate_limits enable row level security;
revoke all on table public.midad_checkout_rate_limits from public, anon, authenticated;
grant select, insert, update on table public.midad_checkout_rate_limits to service_role;

create or replace function public.midad_consume_checkout_rate_limit(
  p_client_hash text,
  p_limit integer default 6,
  p_window_seconds integer default 3600
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := clock_timestamp();
  v_count integer;
begin
  if p_client_hash !~ '^[a-f0-9]{64}$'
     or p_limit < 1 or p_limit > 100
     or p_window_seconds < 60 or p_window_seconds > 86400 then
    raise exception 'invalid rate limit parameters';
  end if;

  insert into public.midad_checkout_rate_limits as current_window
    (client_hash, window_started_at, request_count, updated_at)
  values (p_client_hash, v_now, 1, v_now)
  on conflict (client_hash) do update
  set
    window_started_at = case
      when current_window.window_started_at <= v_now - make_interval(secs => p_window_seconds)
      then v_now else current_window.window_started_at end,
    request_count = case
      when current_window.window_started_at <= v_now - make_interval(secs => p_window_seconds)
      then 1 else current_window.request_count + 1 end,
    updated_at = v_now
  returning request_count into v_count;

  return v_count <= p_limit;
end;
$function$;

revoke all on function public.midad_consume_checkout_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.midad_consume_checkout_rate_limit(text, integer, integer) to service_role;
