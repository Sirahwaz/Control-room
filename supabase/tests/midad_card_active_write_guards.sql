-- Database-level regression tests for MIDAD Card ACTIVE-state invariants.
-- Runs only against a disposable PostgreSQL instance in CI.
DO $card_guard_test$
DECLARE
  v_owner uuid := gen_random_uuid();
  v_pending_owner uuid := gen_random_uuid();
  v_active_account uuid;
  v_pending_account uuid;
  v_active_available uuid;
  v_active_hold uuid;
  v_pending_available uuid;
  v_pending_hold uuid;
  v_card_id uuid;
  v_rejected boolean;
BEGIN
  INSERT INTO auth.users(id) VALUES (v_owner), (v_pending_owner);

  INSERT INTO public.midad_card_ledger_accounts(owner_user_id,account_code,account_class,funding_model,currency)
  VALUES (v_owner,'PREPAID_AVAILABLE','LIABILITY','PREPAID','EUR') RETURNING id INTO v_active_available;
  INSERT INTO public.midad_card_ledger_accounts(owner_user_id,account_code,account_class,funding_model,currency)
  VALUES (v_owner,'PREPAID_AUTH_HOLD','LIABILITY','PREPAID','EUR') RETURNING id INTO v_active_hold;
  INSERT INTO public.midad_card_ledger_accounts(owner_user_id,account_code,account_class,funding_model,currency)
  VALUES (v_pending_owner,'PREPAID_AVAILABLE','LIABILITY','PREPAID','EUR') RETURNING id INTO v_pending_available;
  INSERT INTO public.midad_card_ledger_accounts(owner_user_id,account_code,account_class,funding_model,currency)
  VALUES (v_pending_owner,'PREPAID_AUTH_HOLD','LIABILITY','PREPAID','EUR') RETURNING id INTO v_pending_hold;

  INSERT INTO public.midad_card_accounts(owner_user_id,funding_model,currency,status,available_ledger_account_id,hold_ledger_account_id)
  VALUES (v_owner,'PREPAID','EUR','ACTIVE',v_active_available,v_active_hold) RETURNING id INTO v_active_account;
  INSERT INTO public.midad_card_accounts(owner_user_id,funding_model,currency,status,available_ledger_account_id,hold_ledger_account_id)
  VALUES (v_pending_owner,'PREPAID','EUR','PENDING_FUNDING',v_pending_available,v_pending_hold) RETURNING id INTO v_pending_account;

  -- Direct ACTIVE insert without provider proof must fail.
  v_rejected := false;
  BEGIN
    INSERT INTO public.midad_cards(card_account_id,provider_code,provider_card_ref,status)
    VALUES (v_active_account,'test_issuer','direct-no-proof','ACTIVE');
  EXCEPTION WHEN check_violation THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'direct_active_without_proof_was_accepted'; END IF;

  -- Direct ACTIVE insert with proof but inactive backing account must fail.
  v_rejected := false;
  BEGIN
    INSERT INTO public.midad_cards(card_account_id,provider_code,provider_card_ref,status,provider_state_verified_at,provider_event_ref)
    VALUES (v_pending_account,'test_issuer','direct-pending-account','ACTIVE',now(),'evt-direct-pending');
  EXCEPTION WHEN check_violation THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'direct_active_on_pending_account_was_accepted'; END IF;

  -- PENDING_ISSUANCE -> ACTIVE must validate backing account status.
  INSERT INTO public.midad_cards(card_account_id,provider_code,provider_card_ref,status,provider_state_verified_at,provider_event_ref)
  VALUES (v_pending_account,'test_issuer','pending-to-active','PENDING_ISSUANCE',now(),'evt-pending');
  v_card_id := (SELECT id FROM public.midad_cards WHERE provider_card_ref='pending-to-active');
  v_rejected := false;
  BEGIN
    UPDATE public.midad_cards SET status='ACTIVE',provider_state_verified_at=now(),provider_event_ref='evt-activate-pending'
    WHERE id=v_card_id;
  EXCEPTION WHEN check_violation THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'pending_issuance_activation_on_pending_account_was_accepted'; END IF;

  -- FROZEN -> ACTIVE must validate backing account status too.
  INSERT INTO public.midad_cards(card_account_id,provider_code,provider_card_ref,status,provider_state_verified_at,provider_event_ref)
  VALUES (v_pending_account,'test_issuer','frozen-to-active','FROZEN',now(),'evt-frozen');
  v_card_id := (SELECT id FROM public.midad_cards WHERE provider_card_ref='frozen-to-active');
  v_rejected := false;
  BEGIN
    UPDATE public.midad_cards SET status='ACTIVE',provider_state_verified_at=now(),provider_event_ref='evt-reactivate-pending'
    WHERE id=v_card_id;
  EXCEPTION WHEN check_violation THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'frozen_activation_on_pending_account_was_accepted'; END IF;

  -- Valid ACTIVE insert is accepted when proof and backing account are valid.
  INSERT INTO public.midad_cards(card_account_id,provider_code,provider_card_ref,status,provider_state_verified_at,provider_event_ref)
  VALUES (v_active_account,'test_issuer','valid-active','ACTIVE',now(),'evt-valid')
  RETURNING id INTO v_card_id;

  -- Clearing provider proof while status remains ACTIVE must fail.
  v_rejected := false;
  BEGIN
    UPDATE public.midad_cards SET provider_event_ref=NULL WHERE id=v_card_id;
  EXCEPTION WHEN check_violation THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'active_card_proof_clear_was_accepted'; END IF;

  -- Clearing provider verification timestamp while status remains ACTIVE must fail.\n  v_rejected := false;\n  BEGIN\n    UPDATE public.midad_cards SET provider_state_verified_at=NULL WHERE id=v_card_id;\n  EXCEPTION WHEN check_violation THEN v_rejected := true;\n  END;\n  IF NOT v_rejected THEN RAISE EXCEPTION 'active_card_verification_timestamp_clear_was_accepted'; END IF;\n\n  -- Switching an ACTIVE card to an inactive account must fail.
  v_rejected := false;
  BEGIN
    UPDATE public.midad_cards SET card_account_id=v_pending_account WHERE id=v_card_id;
  EXCEPTION WHEN check_violation THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'active_card_account_switch_to_pending_was_accepted'; END IF;

  -- Verify the card remains active and its proof remains intact after rejected writes.
  IF NOT EXISTS (
    SELECT 1 FROM public.midad_cards
    WHERE id=v_card_id AND status='ACTIVE'
      AND provider_state_verified_at IS NOT NULL
      AND provider_event_ref='evt-valid'
      AND card_account_id=v_active_account
  ) THEN RAISE EXCEPTION 'valid_active_card_changed_after_rejected_update'; END IF;
END;
$card_guard_test$;
