-- RECOVERED FROM: supabase_migrations.schema_migrations.statements[1] on project btkxsrqjgriaafzsacei
-- Provenance: exact SQL statement text recorded by Supabase for the applied migration.
-- This is a ledger-based recovery, not a byte-for-byte recovery of the original Git file.
-- Do not re-apply to the production project; validate on a disposable database first.

create schema if not exists midad_private;
revoke all on schema midad_private from public, anon, authenticated;
grant usage on schema midad_private to service_role;

create table if not exists midad_private.model_providers (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  label text not null,
  base_url text not null,
  protocol text not null default 'openai_chat',
  enabled boolean not null default true,
  priority integer not null default 100,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists midad_private.model_routes (
  id uuid primary key default gen_random_uuid(),
  task_class text not null,
  provider_slug text not null references midad_private.model_providers(slug),
  model text not null,
  enabled boolean not null default true,
  priority integer not null default 100,
  max_output_tokens integer not null default 1200,
  budget_class text not null default 'free',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(task_class, provider_slug, model)
);

create table if not exists midad_private.model_runs (
  id uuid primary key default gen_random_uuid(),
  request_ref text,
  task_class text not null,
  provider_slug text not null,
  model text not null,
  status text not null,
  latency_ms integer,
  prompt_tokens integer,
  completion_tokens integer,
  weighted_tokens numeric,
  http_status integer,
  error_code text,
  error_message text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists midad_private.model_catalog (
  model_id text primary key,
  author text not null,
  model_slug text not null,
  canonical_slug text,
  name text not null,
  description text,
  created_epoch bigint,
  context_length bigint,
  input_modalities jsonb not null default '[]'::jsonb,
  output_modalities jsonb not null default '[]'::jsonb,
  pricing jsonb not null default '{}'::jsonb,
  supported_parameters jsonb not null default '[]'::jsonb,
  top_provider jsonb not null default '{}'::jsonb,
  account_eligible boolean not null default false,
  zdr_eligible boolean not null default false,
  free_pricing boolean not null default false,
  endpoint_check_state text not null default 'pending'
    check (endpoint_check_state in ('pending','checked','empty','failed','not_required')),
  endpoint_count integer not null default 0,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  last_changed_at timestamptz,
  last_endpoint_check_at timestamptz,
  is_listed boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  benchmark_state text not null default 'not_tested'
    check (benchmark_state in ('not_tested','pending','passed','failed','rate_limited')),
  benchmark_score numeric(5,2),
  last_benchmark_at timestamptz,
  benchmark_error text
);

create table if not exists midad_private.model_endpoint_catalog (
  endpoint_key text primary key,
  model_id text not null references midad_private.model_catalog(model_id) on delete cascade,
  provider_name text not null,
  endpoint_name text not null,
  tag text,
  status integer,
  quantization text,
  context_length bigint,
  max_completion_tokens bigint,
  max_prompt_tokens bigint,
  pricing jsonb not null default '{}'::jsonb,
  supported_parameters jsonb not null default '[]'::jsonb,
  uptime_metrics jsonb not null default '{}'::jsonb,
  latency_metrics jsonb not null default '{}'::jsonb,
  throughput_metrics jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  is_listed boolean not null default true
);

create table if not exists midad_private.model_recommendations (
  id uuid primary key default gen_random_uuid(),
  model_id text not null references midad_private.model_catalog(model_id) on delete cascade,
  task_class text not null,
  recommendation_score numeric(5,2) not null default 0,
  recommendation_reason text not null,
  eligibility_state text not null default 'pending'
    check (eligibility_state in ('pending','eligible_zdr','eligible_safety_retention','blocked','ineligible')),
  benchmark_state text not null default 'not_tested'
    check (benchmark_state in ('not_tested','queued','passed','failed','rate_limited')),
  approval_state text not null default 'pending'
    check (approval_state in ('pending','approved','rejected')),
  auto_route_eligible boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(model_id, task_class)
);

create table if not exists midad_private.model_discovery_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running'
    check (status in ('running','completed','partial','failed','timed_out','busy')),
  source text not null default 'scheduled',
  global_models_count integer not null default 0,
  account_eligible_count integer not null default 0,
  zdr_model_count integer not null default 0,
  new_models_count integer not null default 0,
  changed_models_count integer not null default 0,
  endpoint_checks_count integer not null default 0,
  endpoint_failures_count integer not null default 0,
  recommendations_count integer not null default 0,
  error_message text,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists model_routes_provider_slug_idx on midad_private.model_routes(provider_slug);
create index if not exists model_routes_task_idx on midad_private.model_routes(task_class, enabled, priority);
create index if not exists model_runs_task_time_idx on midad_private.model_runs(task_class, created_at desc);
create index if not exists model_catalog_benchmark_idx on midad_private.model_catalog(account_eligible, zdr_eligible, free_pricing, benchmark_state, last_benchmark_at);
create index if not exists model_catalog_discovery_queue_idx on midad_private.model_catalog(endpoint_check_state, last_endpoint_check_at, last_seen_at desc);
create index if not exists model_catalog_eligibility_idx on midad_private.model_catalog(account_eligible, zdr_eligible, free_pricing, is_listed);
create index if not exists model_endpoint_active_idx on midad_private.model_endpoint_catalog(model_id, is_listed, provider_name);
create index if not exists model_endpoint_model_idx on midad_private.model_endpoint_catalog(model_id);
create index if not exists model_endpoint_provider_idx on midad_private.model_endpoint_catalog(provider_name);
create index if not exists model_recommendations_queue_idx on midad_private.model_recommendations(benchmark_state, eligibility_state, recommendation_score desc);
create index if not exists model_discovery_runs_recent_idx on midad_private.model_discovery_runs(started_at desc);
create unique index if not exists model_discovery_one_running_idx on midad_private.model_discovery_runs(status) where status='running';

alter table midad_private.model_providers enable row level security;
alter table midad_private.model_routes enable row level security;
alter table midad_private.model_runs enable row level security;
alter table midad_private.model_catalog enable row level security;
alter table midad_private.model_endpoint_catalog enable row level security;
alter table midad_private.model_recommendations enable row level security;
alter table midad_private.model_discovery_runs enable row level security;

revoke all on all tables in schema midad_private from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema midad_private to service_role;

insert into midad_private.model_providers(slug,label,base_url,protocol,enabled,priority,metadata)
values ('openrouter','OpenRouter','https://openrouter.ai/api/v1','openai_chat',true,20,
  jsonb_build_object('managed_by','midad-core-migration','credential_state','pending_target_secret','routing_enabled',false))
on conflict (slug) do nothing;
