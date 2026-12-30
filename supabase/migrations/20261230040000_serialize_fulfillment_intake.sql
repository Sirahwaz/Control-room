-- Serialize intake attempts for one paid fulfillment job.
-- The job row lock makes concurrent identical retries observe the committed
-- READY_FOR_REVIEW state and return already_submitted instead of racing.
CREATE OR REPLACE FUNCTION public.midad_submit_fulfillment_intake(
  p_status_token_hash text,
  p_checkout_url text,
  p_issue_summary text,
  p_expected_outcome text,
  p_technology_stack text,
  p_sanitized_evidence text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_intent public.midad_payment_intents%rowtype;
  v_job public.midad_fulfillment_jobs%rowtype;
  v_existing public.midad_fulfillment_submissions%rowtype;
  v_submission_id uuid;
BEGIN
  IF p_status_token_hash !~ '^[a-f0-9]{64}$' THEN
    RETURN jsonb_build_object('ok',false,'error','not_eligible');
  END IF;

  SELECT * INTO v_intent
  FROM public.midad_payment_intents
  WHERE public_token_hash = p_status_token_hash
  LIMIT 1;

  IF NOT FOUND OR v_intent.status <> 'PAID'
     OR v_intent.asset <> 'USDC' OR v_intent.network <> 'base'
     OR v_intent.metadata->>'product_code' <> 'single-path-checkout-diagnostic-v1' THEN
    RETURN jsonb_build_object('ok',false,'error','not_eligible');
  END IF;

  -- Serialize all intake attempts for this job. A waiter sees the committed
  -- READY_FOR_REVIEW state and can safely return the existing identical row.
  SELECT * INTO v_job
  FROM public.midad_fulfillment_jobs
  WHERE payment_intent_id = v_intent.id
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok',false,'error','not_eligible');
  END IF;

  IF v_job.status = 'READY_FOR_REVIEW' THEN
    SELECT * INTO v_existing
    FROM public.midad_fulfillment_submissions
    WHERE job_id = v_job.id;

    IF FOUND
       AND v_existing.checkout_url = p_checkout_url
       AND v_existing.issue_summary = p_issue_summary
       AND v_existing.expected_outcome = p_expected_outcome
       AND v_existing.technology_stack IS NOT DISTINCT FROM p_technology_stack
       AND v_existing.sanitized_evidence IS NOT DISTINCT FROM p_sanitized_evidence THEN
      RETURN jsonb_build_object('ok',true,'state','already_submitted','submission_id',v_existing.id);
    END IF;

    RETURN jsonb_build_object('ok',false,'error','submission_locked');
  END IF;

  IF v_job.status <> 'AWAITING_CUSTOMER_INPUT' THEN
    RETURN jsonb_build_object('ok',false,'error','not_eligible');
  END IF;

  INSERT INTO public.midad_fulfillment_submissions
    (job_id,checkout_url,issue_summary,expected_outcome,technology_stack,sanitized_evidence)
  VALUES
    (v_job.id,p_checkout_url,p_issue_summary,p_expected_outcome,p_technology_stack,p_sanitized_evidence)
  ON CONFLICT (job_id) DO NOTHING
  RETURNING id INTO v_submission_id;

  IF v_submission_id IS NULL THEN
    RETURN jsonb_build_object('ok',false,'error','submission_locked');
  END IF;

  UPDATE public.midad_fulfillment_jobs
  SET status='READY_FOR_REVIEW', updated_at=now()
  WHERE id=v_job.id AND status='AWAITING_CUSTOMER_INPUT';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'fulfillment state changed during intake';
  END IF;

  RETURN jsonb_build_object('ok',true,'state','submitted','submission_id',v_submission_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.midad_submit_fulfillment_intake(text,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.midad_submit_fulfillment_intake(text,text,text,text,text,text) TO service_role;
