CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;

CREATE TABLE public.midad_payment_intents (
  id uuid PRIMARY KEY,
  external_reference text NOT NULL,
  expected_amount numeric NOT NULL,
  asset text NOT NULL,
  network text NOT NULL,
  recipient_address text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING',
  expires_at timestamptz,
  receipt_id uuid,
  paid_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  public_token_hash text
);

CREATE TABLE public.midad_fulfillment_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_intent_id uuid NOT NULL UNIQUE REFERENCES public.midad_payment_intents(id),
  receipt_id uuid NOT NULL,
  product_code text,
  status text NOT NULL DEFAULT 'NEEDS_CLASSIFICATION',
  paid_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  delivery_reference text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE public.midad_fulfillment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL UNIQUE REFERENCES public.midad_fulfillment_jobs(id),
  checkout_url text NOT NULL,
  issue_summary text NOT NULL,
  expected_outcome text NOT NULL,
  technology_stack text,
  sanitized_evidence text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.midad_payment_intents
  (id,external_reference,expected_amount,asset,network,recipient_address,status,paid_at,metadata,public_token_hash)
VALUES
  ('00000000-0000-4000-8000-000000000101','ci-race-test',5,'USDC','base',
   '0x0000000000000000000000000000000000000001','PAID',now(),
   '{"product_code":"single-path-checkout-diagnostic-v1"}',repeat('a',64));

INSERT INTO public.midad_fulfillment_jobs
  (id,payment_intent_id,receipt_id,product_code,status,paid_at)
VALUES
  ('00000000-0000-4000-8000-000000000201',
   '00000000-0000-4000-8000-000000000101',
   '00000000-0000-4000-8000-000000000301',
   'single-path-checkout-diagnostic-v1','AWAITING_CUSTOMER_INPUT',now());
