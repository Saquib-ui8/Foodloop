-- ============================================================================
-- FOODLOOP — Migration 005: Complete Workflow RPCs, Delivery Methods,
-- Duplicate Approval/Notification Guards, Certificate Templates & Verification
-- Safe & backward-compatible; preserves all existing data and Super Admin.
-- ============================================================================

-- 0. Internal non-user-accessible authorization schema for verified system triggers/RPCs
CREATE SCHEMA IF NOT EXISTS private_internal;
REVOKE ALL ON SCHEMA private_internal FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS private_internal.authorized_profile_reward_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  txid BIGINT NOT NULL DEFAULT txid_current(),
  user_id UUID NOT NULL,
  points_delta INTEGER NOT NULL,
  allow_streak BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS private_internal.authorized_profile_onboarding_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  txid BIGINT NOT NULL DEFAULT txid_current(),
  user_id UUID NOT NULL,
  target_role user_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS private_internal.authorized_community_like_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  txid BIGINT NOT NULL DEFAULT txid_current(),
  post_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

REVOKE ALL ON TABLE private_internal.authorized_profile_reward_updates FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE private_internal.authorized_profile_onboarding_updates FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE private_internal.authorized_community_like_updates FROM PUBLIC, anon, authenticated;

-- Update guard_profile_role() to validate verified system reward/streak updates and one-time onboarding
-- role/completion changes via private_internal tables (eliminating direct user self-onboarding bypass).
CREATE OR REPLACE FUNCTION public.guard_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_auth_id UUID;
  v_onboarding_auth_id UUID;
  v_points_delta INTEGER;
  v_streak_changed BOOLEAN;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.role = 'admin' THEN
      RAISE EXCEPTION 'Admin privileges cannot be self-assigned.';
    END IF;
    NEW.reward_points := 0;
    NEW.is_suspended := false;
    NEW.streak_days := 0;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NOT public.is_admin() THEN
      IF OLD.onboarding_completed = true AND NEW.onboarding_completed = false THEN
        RAISE EXCEPTION 'Onboarding status cannot be reverted.';
      END IF;

      IF (NEW.role IS DISTINCT FROM OLD.role) OR (NEW.onboarding_completed IS DISTINCT FROM OLD.onboarding_completed) THEN
        IF OLD.role <> 'admin'
           AND OLD.onboarding_completed = false
           AND NEW.onboarding_completed = true
           AND NEW.role IN ('restaurant', 'hotel', 'ngo', 'volunteer', 'individual_donor', 'recipient') THEN
          DELETE FROM private_internal.authorized_profile_onboarding_updates o
          WHERE o.id = (
            SELECT candidate.id
            FROM private_internal.authorized_profile_onboarding_updates candidate
            WHERE candidate.txid = txid_current()
              AND candidate.user_id = NEW.id
              AND candidate.target_role = NEW.role
            ORDER BY candidate.created_at ASC
            LIMIT 1
          )
          RETURNING o.id INTO v_onboarding_auth_id;

          IF v_onboarding_auth_id IS NULL THEN
            RAISE EXCEPTION 'Onboarding completion and account role changes require a verified onboarding action.';
          END IF;
        ELSE
          RAISE EXCEPTION 'Only administrators can change account roles or onboarding status.';
        END IF;
      END IF;

      IF NEW.is_suspended <> OLD.is_suspended OR NEW.is_verified <> OLD.is_verified THEN
        RAISE EXCEPTION 'Only administrators can change verification or suspension status.';
      END IF;

      v_points_delta := COALESCE(NEW.reward_points, 0) - COALESCE(OLD.reward_points, 0);
      v_streak_changed := (NEW.streak_days IS DISTINCT FROM OLD.streak_days)
                          OR (NEW.last_donation_date IS DISTINCT FROM OLD.last_donation_date);

      IF (NEW.reward_points IS DISTINCT FROM OLD.reward_points) OR v_streak_changed THEN
        DELETE FROM private_internal.authorized_profile_reward_updates a
        WHERE a.id = (
          SELECT candidate.id
          FROM private_internal.authorized_profile_reward_updates candidate
          WHERE candidate.txid = txid_current()
            AND candidate.user_id = NEW.id
            AND candidate.points_delta = v_points_delta
            AND (NOT v_streak_changed OR candidate.allow_streak = true)
          ORDER BY candidate.created_at ASC
          LIMIT 1
        )
        RETURNING a.id INTO v_auth_id;

        IF v_auth_id IS NULL THEN
          RAISE EXCEPTION 'Reward points and streaks can only be updated by verified system actions.';
        END IF;
      END IF;
    END IF;
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

-- Remove hardcoded default distance so unmeasured tasks store NULL instead of a fabricated distance
ALTER TABLE public.volunteer_tasks
  ALTER COLUMN distance_km DROP NOT NULL,
  ALTER COLUMN distance_km DROP DEFAULT;

-- Harden one-time Google OAuth onboarding RPC using private_internal ticket instead of GUC
CREATE OR REPLACE FUNCTION public.complete_initial_profile(
  p_role TEXT,
  p_full_name TEXT,
  p_phone TEXT,
  p_city TEXT,
  p_location TEXT,
  p_language TEXT DEFAULT 'en',
  p_org_name TEXT DEFAULT NULL,
  p_reg_no TEXT DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_role NOT IN ('restaurant', 'hotel', 'ngo', 'volunteer', 'individual_donor', 'recipient') THEN
    RAISE EXCEPTION 'Invalid role selection.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found.';
  END IF;

  IF v_profile.is_suspended THEN
    RAISE EXCEPTION 'Suspended accounts cannot complete onboarding.';
  END IF;

  IF v_profile.role = 'admin' THEN
    RAISE EXCEPTION 'Admin profile cannot be modified via onboarding.';
  END IF;

  IF v_profile.onboarding_completed = true THEN
    RAISE EXCEPTION 'Initial profile onboarding is already completed.';
  END IF;

  INSERT INTO private_internal.authorized_profile_onboarding_updates (txid, user_id, target_role)
  VALUES (txid_current(), v_uid, p_role::user_role);

  UPDATE public.profiles
  SET full_name = COALESCE(NULLIF(trim(p_full_name), ''), full_name),
      phone = COALESCE(trim(p_phone), phone),
      city = COALESCE(trim(p_city), city),
      location = COALESCE(trim(p_location), location),
      language_preference = CASE WHEN p_language IN ('en','hi','mr','gu','bn','ta','te','kn','ml','pa','ur','or','as') THEN p_language ELSE 'en' END,
      role = p_role::user_role,
      onboarding_completed = true,
      updated_at = NOW()
  WHERE id = v_uid
  RETURNING * INTO v_profile;

  IF p_role IN ('restaurant', 'hotel', 'ngo') AND NULLIF(trim(COALESCE(p_org_name, '')), '') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.organisations WHERE owner_id = v_uid) THEN
      INSERT INTO public.organisations (owner_id, name, type, registration_number, fssai_number, address, city)
      VALUES (
        v_uid,
        trim(p_org_name),
        p_role,
        CASE WHEN p_role = 'ngo' THEN NULLIF(trim(COALESCE(p_reg_no, '')), '') ELSE NULL END,
        CASE WHEN p_role <> 'ngo' THEN NULLIF(trim(COALESCE(p_reg_no, '')), '') ELSE NULL END,
        COALESCE(trim(p_location), ''),
        COALESCE(trim(p_city), '')
      );
    END IF;
  END IF;

  RETURN v_profile;
END;
$$;

-- 1. Delivery methods & recipient receipt confirmation columns
ALTER TABLE public.donations
  ADD COLUMN IF NOT EXISTS delivery_method TEXT NOT NULL DEFAULT 'volunteer_delivery'
    CHECK (delivery_method IN ('volunteer_delivery', 'donor_delivery', 'self_pickup', 'ngo_collection')),
  ADD COLUMN IF NOT EXISTS recipient_confirmed_at TIMESTAMPTZ;

ALTER TABLE public.food_requests
  ADD COLUMN IF NOT EXISTS delivery_method TEXT NOT NULL DEFAULT 'volunteer_delivery'
    CHECK (delivery_method IN ('volunteer_delivery', 'donor_delivery', 'self_pickup', 'ngo_collection'));

ALTER TABLE public.deliveries
  ADD COLUMN IF NOT EXISTS recipient_confirmed_at TIMESTAMPTZ;

-- 2. Certificate templates & per-user uniqueness (allows Donor + Volunteer + NGO certificates per donation)
ALTER TABLE public.certificates
  ADD COLUMN IF NOT EXISTS recipient_role_template TEXT NOT NULL DEFAULT 'donor'
    CHECK (recipient_role_template IN ('donor', 'volunteer', 'ngo'));

ALTER TABLE public.certificates
  DROP CONSTRAINT IF EXISTS certificates_donation_id_key;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'certificates_user_donation_unique'
  ) THEN
    ALTER TABLE public.certificates
      ADD CONSTRAINT certificates_user_donation_unique UNIQUE (user_id, donation_id);
  END IF;
END $$;

-- 3. Expand platform_settings governance defaults safely
UPDATE public.platform_settings
SET setting_value = jsonb_build_object(
  'require_restaurant_approval', COALESCE((setting_value->>'require_restaurant_approval')::boolean, (setting_value->>'require_org_approval')::boolean, true),
  'require_hotel_approval', COALESCE((setting_value->>'require_hotel_approval')::boolean, (setting_value->>'require_org_approval')::boolean, true),
  'require_ngo_approval', COALESCE((setting_value->>'require_ngo_approval')::boolean, (setting_value->>'require_org_approval')::boolean, true),
  'community_enabled', COALESCE((setting_value->>'community_enabled')::boolean, true),
  'auto_flag_servings_threshold', COALESCE((setting_value->>'auto_flag_servings_threshold')::integer, 400)
)
WHERE id = 'general';

-- 4. Update organisation approval check to respect granular platform_settings
CREATE OR REPLACE FUNCTION public.is_approved_for_restricted_actions()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles;
  v_settings JSONB;
  v_req BOOLEAN := true;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND OR v_profile.is_suspended THEN
    RETURN false;
  END IF;

  IF v_profile.role IN ('admin', 'individual_donor', 'recipient', 'volunteer') THEN
    RETURN true;
  END IF;

  SELECT setting_value INTO v_settings FROM public.platform_settings WHERE id = 'general';
  IF v_profile.role = 'restaurant' THEN
    v_req := COALESCE((v_settings->>'require_restaurant_approval')::boolean, true);
  ELSIF v_profile.role = 'hotel' THEN
    v_req := COALESCE((v_settings->>'require_hotel_approval')::boolean, true);
  ELSIF v_profile.role = 'ngo' THEN
    v_req := COALESCE((v_settings->>'require_ngo_approval')::boolean, true);
  END IF;

  IF NOT v_req THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.organisations o
    WHERE o.owner_id = auth.uid() AND o.verified_status = 'verified'
  );
END;
$$;

-- 5. Allow accepted -> delivered for direct delivery methods (self_pickup / donor_delivery / ngo_collection)
CREATE OR REPLACE FUNCTION public.validate_donation_status_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  allowed BOOLEAN := false;
BEGIN
  IF NEW.status = OLD.status THEN
    IF NEW.delivery_method IS DISTINCT FROM OLD.delivery_method
       AND OLD.status IN ('accepted', 'picked_up', 'delivered')
       AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Delivery method cannot be changed after a request has been accepted.';
    END IF;
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  IF OLD.status IN ('delivered', 'expired', 'rejected', 'cancelled') THEN
    RAISE EXCEPTION 'Cannot transition donation from terminal status %', OLD.status;
  END IF;

  IF NEW.delivery_method IS DISTINCT FROM OLD.delivery_method
     AND OLD.status IN ('accepted', 'picked_up')
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Delivery method cannot be changed after a request has been accepted.';
  END IF;

  IF OLD.status = 'draft' AND NEW.status IN ('pending_verification', 'available', 'cancelled') THEN allowed := true;
  ELSIF OLD.status = 'pending_verification' AND NEW.status IN ('available', 'rejected', 'cancelled') THEN allowed := true;
  ELSIF OLD.status = 'available' AND NEW.status IN ('requested', 'pending_verification', 'expired', 'rejected', 'cancelled') THEN allowed := true;
  ELSIF OLD.status = 'requested' AND NEW.status IN ('accepted', 'available', 'rejected', 'cancelled', 'expired') THEN allowed := true;
  ELSIF OLD.status = 'accepted' AND NEW.status IN ('picked_up', 'delivered', 'cancelled', 'expired') THEN allowed := true;
  ELSIF OLD.status = 'picked_up' AND NEW.status IN ('delivered', 'cancelled') THEN allowed := true;
  END IF;

  IF NOT allowed THEN
    RAISE EXCEPTION 'Invalid donation status transition from % to %', OLD.status, NEW.status;
  END IF;

  IF NEW.status = 'delivered'
     AND OLD.delivery_method = 'volunteer_delivery'
     AND NOT public.is_admin() THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.volunteer_tasks vt
      WHERE vt.donation_id = NEW.id AND vt.status = 'delivered'
    ) AND NOT EXISTS (
      SELECT 1 FROM public.deliveries del
      WHERE del.donation_id = NEW.id
    ) THEN
      RAISE EXCEPTION 'Volunteer delivery donations can only be marked delivered after a volunteer completes the delivery task.';
    END IF;
  END IF;

  IF NEW.best_before <= NOW() AND NEW.status IN ('available', 'requested', 'accepted', 'picked_up', 'delivered') THEN
    RAISE EXCEPTION 'Expired food cannot be distributed.';
  END IF;

  NEW.updated_at := NOW();

  INSERT INTO public.donation_status_history (donation_id, from_status, to_status, changed_by)
  VALUES (NEW.id, OLD.status, NEW.status, auth.uid());

  RETURN NEW;
END;
$$;

-- Safe idempotent donor reward + streak + certificate trigger on delivery
CREATE OR REPLACE FUNCTION public.handle_donation_delivered()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  donor_pts INTEGER;
  v_ledger_id UUID;
  cert_num TEXT;
  v_today DATE := (NOW() AT TIME ZONE 'Asia/Kolkata')::date;
  v_donor public.profiles;
BEGIN
  IF NEW.status = 'delivered' AND OLD.status <> 'delivered' THEN
    donor_pts := GREATEST(25, LEAST(300, NEW.servings * 2));

    INSERT INTO public.rewards_ledger (user_id, points, reason, source_type, source_id)
    VALUES (
      NEW.donor_id,
      donor_pts,
      'Verified food rescue delivery: ' || NEW.food_name,
      'donation_delivered',
      NEW.id
    )
    ON CONFLICT (user_id, source_type, source_id) DO NOTHING
    RETURNING id INTO v_ledger_id;

    IF v_ledger_id IS NOT NULL THEN
      SELECT * INTO v_donor FROM public.profiles WHERE id = NEW.donor_id;

      INSERT INTO private_internal.authorized_profile_reward_updates (txid, user_id, points_delta, allow_streak)
      VALUES (txid_current(), NEW.donor_id, donor_pts, true);

      UPDATE public.profiles
      SET reward_points = reward_points + donor_pts,
          streak_days = CASE
            WHEN v_donor.last_donation_date = v_today THEN GREATEST(1, v_donor.streak_days)
            WHEN v_donor.last_donation_date = (v_today - 1) THEN v_donor.streak_days + 1
            ELSE 1
          END,
          last_donation_date = v_today
      WHERE id = NEW.donor_id;

      cert_num := 'FL-' || to_char(NOW(), 'YYYYMMDD') || '-' || upper(substring(NEW.id::text, 1, 6));
      INSERT INTO public.certificates (certificate_number, user_id, donation_id, servings, quantity_kg, recipient_role_template)
      VALUES (
        cert_num,
        NEW.donor_id,
        NEW.id,
        NEW.servings,
        NEW.quantity_kg,
        CASE WHEN v_donor.role = 'ngo' THEN 'ngo' ELSE 'donor' END
      )
      ON CONFLICT (user_id, donation_id) DO NOTHING;

      INSERT INTO public.notifications (user_id, title, message, type, link)
      VALUES (
        NEW.donor_id,
        'Donation Delivered & Certificate Issued',
        'Your donation "' || NEW.food_name || '" (' || NEW.servings || ' servings) was delivered. You earned +' || donor_pts || ' points!',
        'delivered',
        '/rewards'
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 6. Atomic Workflow RPCs (Enforces RLS-safe state sync across roles)

-- A. Submit food request (Recipient / Approved NGO / Super Admin)
CREATE OR REPLACE FUNCTION public.submit_food_request(
  p_donation_id UUID,
  p_servings INTEGER,
  p_notes TEXT,
  p_delivery_method TEXT DEFAULT 'volunteer_delivery'
)
RETURNS public.food_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles;
  v_donation public.donations;
  v_existing public.food_requests;
  v_req public.food_requests;
  v_method TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.is_suspended THEN
    RAISE EXCEPTION 'Account is inactive or suspended.';
  END IF;

  IF v_profile.role NOT IN ('ngo', 'recipient', 'admin') THEN
    RAISE EXCEPTION 'Only NGOs, Food Recipients, or Super Admin can request food.';
  END IF;

  IF NOT public.is_approved_for_restricted_actions() THEN
    RAISE EXCEPTION 'Your organisation is pending Super Admin approval before requesting food.';
  END IF;

  v_method := CASE
    WHEN p_delivery_method IN ('volunteer_delivery', 'donor_delivery', 'self_pickup', 'ngo_collection')
      THEN p_delivery_method
    ELSE 'volunteer_delivery'
  END;

  SELECT * INTO v_donation FROM public.donations WHERE id = p_donation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Donation not found.';
  END IF;
  IF v_donation.donor_id = v_uid THEN
    RAISE EXCEPTION 'You cannot request your own donation.';
  END IF;
  IF v_donation.status <> 'available' THEN
    RAISE EXCEPTION 'This donation is no longer available (current status: %).', v_donation.status;
  END IF;
  IF v_donation.best_before <= NOW() THEN
    RAISE EXCEPTION 'Expired food cannot be requested or distributed.';
  END IF;

  SELECT * INTO v_existing
  FROM public.food_requests
  WHERE donation_id = p_donation_id AND requester_id = v_uid;

  IF FOUND THEN
    IF v_existing.status <> 'cancelled' THEN
      RAISE EXCEPTION 'You have already requested this donation.';
    END IF;
    UPDATE public.food_requests
    SET servings_requested = GREATEST(1, LEAST(p_servings, v_donation.servings)),
        pickup_notes = COALESCE(trim(p_notes), ''),
        delivery_method = v_method,
        status = 'pending',
        updated_at = NOW()
    WHERE id = v_existing.id
    RETURNING * INTO v_req;
  ELSE
    INSERT INTO public.food_requests (donation_id, requester_id, servings_requested, pickup_notes, delivery_method)
    VALUES (
      p_donation_id,
      v_uid,
      GREATEST(1, LEAST(p_servings, v_donation.servings)),
      COALESCE(trim(p_notes), ''),
      v_method
    )
    RETURNING * INTO v_req;
  END IF;

  UPDATE public.donations
  SET status = 'requested', delivery_method = v_method
  WHERE id = p_donation_id;

  INSERT INTO public.notifications (user_id, title, message, type, link)
  VALUES (
    v_donation.donor_id,
    'New Food Rescue Request',
    v_profile.full_name || ' requested "' || v_donation.food_name || '" (' || v_req.servings_requested || ' servings).',
    'request',
    '/dashboard'
  );

  RETURN v_req;
END;
$$;

-- B. Cancel pending food request
CREATE OR REPLACE FUNCTION public.cancel_food_request(p_request_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_req public.food_requests;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;

  SELECT * INTO v_req FROM public.food_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found.'; END IF;

  IF v_req.requester_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'You can only cancel your own request.';
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending requests can be cancelled.';
  END IF;

  UPDATE public.food_requests SET status = 'cancelled', updated_at = NOW() WHERE id = p_request_id;

  IF NOT EXISTS (
    SELECT 1 FROM public.food_requests
    WHERE donation_id = v_req.donation_id AND status IN ('pending', 'accepted')
  ) THEN
    UPDATE public.donations SET status = 'available' WHERE id = v_req.donation_id AND status = 'requested';
  END IF;
END;
$$;

-- C. Process food request (Donor or Super Admin Accept/Reject)
CREATE OR REPLACE FUNCTION public.process_food_request(
  p_request_id UUID,
  p_decision TEXT,
  p_delivery_method TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_req public.food_requests;
  v_donation public.donations;
  v_requester public.profiles;
  v_actor public.profiles;
  v_method TEXT;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF p_decision NOT IN ('accepted', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_actor.is_suspended THEN
    RAISE EXCEPTION 'Account is inactive or suspended.';
  END IF;
  IF v_actor.role NOT IN ('restaurant', 'hotel', 'ngo', 'individual_donor', 'admin') THEN
    RAISE EXCEPTION 'Only donors or Super Admin can process food requests.';
  END IF;

  SELECT * INTO v_req FROM public.food_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Food request not found.'; END IF;

  SELECT * INTO v_donation FROM public.donations WHERE id = v_req.donation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Donation not found.'; END IF;

  IF v_donation.donor_id IS DISTINCT FROM v_uid AND v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Only the donor or Super Admin can process this request.';
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'This request has already been processed (%).', v_req.status;
  END IF;

  SELECT * INTO v_requester FROM public.profiles WHERE id = v_req.requester_id;

  v_method := COALESCE(
    NULLIF(p_delivery_method, ''),
    v_req.delivery_method,
    'volunteer_delivery'
  );
  IF v_method NOT IN ('volunteer_delivery', 'donor_delivery', 'self_pickup', 'ngo_collection') THEN
    v_method := 'volunteer_delivery';
  END IF;

  IF p_decision = 'accepted' THEN
    IF v_actor.role <> 'admin' AND NOT public.is_approved_for_restricted_actions() THEN
      RAISE EXCEPTION 'Your organisation must be approved before accepting food requests.';
    END IF;
    IF v_donation.best_before <= NOW() THEN
      RAISE EXCEPTION 'Expired food cannot be accepted or distributed.';
    END IF;
    IF v_donation.status NOT IN ('available', 'requested') THEN
      RAISE EXCEPTION 'Donation is already % and cannot be accepted again.', v_donation.status;
    END IF;

    UPDATE public.food_requests
    SET status = 'accepted', delivery_method = v_method, updated_at = NOW()
    WHERE id = p_request_id;

    UPDATE public.food_requests
    SET status = 'rejected', updated_at = NOW()
    WHERE donation_id = v_donation.id AND id <> p_request_id AND status = 'pending';

    UPDATE public.donations
    SET status = 'accepted', delivery_method = v_method
    WHERE id = v_donation.id;

    IF v_method = 'volunteer_delivery' THEN
      INSERT INTO public.volunteer_tasks (
        donation_id, request_id, pickup_address, delivery_address,
        distance_km, estimated_minutes_min, estimated_minutes_max, estimated_arrival_at,
        status, reward_points
      )
      VALUES (
        v_donation.id,
        v_req.id,
        v_donation.pickup_address || ', ' || v_donation.city,
        COALESCE(NULLIF(v_req.pickup_notes, ''), COALESCE(v_requester.location, v_donation.city)),
        NULL,
        NULL,
        NULL,
        NULL,
        'open',
        GREATEST(35, LEAST(120, v_donation.servings))
      )
      ON CONFLICT (donation_id) DO NOTHING;
    END IF;

    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (
      v_req.requester_id,
      'Food Request Accepted!',
      'Your request for "' || v_donation.food_name || '" was accepted (' || replace(v_method, '_', ' ') || ').',
      'accepted',
      '/dashboard'
    );

    INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
    VALUES (
      v_uid,
      'REQUEST_ACCEPTED',
      'food_request',
      p_request_id::text,
      jsonb_build_object(
        'summary', v_actor.full_name || ' accepted request by ' || COALESCE(v_requester.full_name, 'Recipient') || ' for "' || v_donation.food_name || '"',
        'food_name', v_donation.food_name,
        'requester_name', v_requester.full_name,
        'delivery_method', v_method
      )
    );
  ELSE
    UPDATE public.food_requests SET status = 'rejected', updated_at = NOW() WHERE id = p_request_id;

    IF NOT EXISTS (
      SELECT 1 FROM public.food_requests WHERE donation_id = v_donation.id AND status IN ('pending', 'accepted')
    ) THEN
      UPDATE public.donations SET status = 'available' WHERE id = v_donation.id AND status = 'requested';
    END IF;

    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (
      v_req.requester_id,
      'Food Request Declined',
      'Your request for "' || v_donation.food_name || '" was declined.',
      'system',
      '/find-food'
    );

    INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
    VALUES (
      v_uid,
      'REQUEST_REJECTED',
      'food_request',
      p_request_id::text,
      jsonb_build_object(
        'summary', v_actor.full_name || ' declined request by ' || COALESCE(v_requester.full_name, 'Recipient') || ' for "' || v_donation.food_name || '"',
        'food_name', v_donation.food_name,
        'requester_name', v_requester.full_name
      )
    );
  END IF;
END;
$$;

-- D. Volunteer claims an open rescue task atomically
CREATE OR REPLACE FUNCTION public.claim_volunteer_task(p_task_id UUID)
RETURNS public.volunteer_tasks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles;
  v_task public.volunteer_tasks;
  v_donation public.donations;
  v_req public.food_requests;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.is_suspended THEN RAISE EXCEPTION 'Account inactive or suspended.'; END IF;
  IF v_profile.role NOT IN ('volunteer', 'admin') THEN
    RAISE EXCEPTION 'Only Volunteers or Super Admin can accept rescue assignments.';
  END IF;

  SELECT * INTO v_task FROM public.volunteer_tasks WHERE id = p_task_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Volunteer task not found.'; END IF;
  IF v_task.status <> 'open' OR v_task.volunteer_id IS NOT NULL THEN
    RAISE EXCEPTION 'This assignment has already been claimed by another volunteer.';
  END IF;

  UPDATE public.volunteer_tasks
  SET volunteer_id = v_uid,
      status = 'assigned'
  WHERE id = p_task_id
  RETURNING * INTO v_task;

  SELECT * INTO v_donation FROM public.donations WHERE id = v_task.donation_id;
  IF FOUND THEN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (
      v_donation.donor_id,
      'Volunteer Assigned for Pickup',
      v_profile.full_name || ' accepted pickup for "' || v_donation.food_name || '".',
      'pickup',
      '/dashboard'
    );
  END IF;

  IF v_task.request_id IS NOT NULL THEN
    SELECT * INTO v_req FROM public.food_requests WHERE id = v_task.request_id;
    IF FOUND THEN
      INSERT INTO public.notifications (user_id, title, message, type, link)
      VALUES (
        v_req.requester_id,
        'Volunteer Assigned!',
        v_profile.full_name || ' accepted pickup for your meal. '
          || CASE
               WHEN v_task.estimated_minutes_min IS NOT NULL AND v_task.estimated_minutes_max IS NOT NULL
                 THEN 'Estimated delivery: ' || v_task.estimated_minutes_min || '–' || v_task.estimated_minutes_max || ' minutes (approx).'
               ELSE 'Delivery time estimate unavailable until route distance is confirmed.'
             END,
        'pickup',
        '/dashboard'
      );
    END IF;
  END IF;

  RETURN v_task;
END;
$$;

-- E. Volunteer advances task status & syncs donations + deliveries + verified points
CREATE OR REPLACE FUNCTION public.advance_volunteer_task(
  p_task_id UUID,
  p_next_status volunteer_task_status,
  p_proof_url TEXT DEFAULT NULL
)
RETURNS public.volunteer_tasks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles;
  v_task public.volunteer_tasks;
  v_donation public.donations;
  v_has_donation BOOLEAN := false;
  v_req_id UUID;
  v_req_requester_id UUID;
  v_allowed BOOLEAN := false;
  v_ledger_id UUID;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.is_suspended THEN
    RAISE EXCEPTION 'Account is inactive or suspended.';
  END IF;
  IF v_profile.role NOT IN ('volunteer', 'admin') THEN
    RAISE EXCEPTION 'Only registered Volunteers or Super Admin can update delivery tasks.';
  END IF;

  SELECT * INTO v_task FROM public.volunteer_tasks WHERE id = p_task_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Volunteer task not found.'; END IF;

  IF v_task.volunteer_id IS DISTINCT FROM v_uid AND v_profile.role <> 'admin' THEN
    RAISE EXCEPTION 'You can only update tasks assigned to you.';
  END IF;

  IF v_task.status = p_next_status THEN
    RETURN v_task;
  END IF;

  IF v_task.status = 'assigned' AND p_next_status IN ('en_route_pickup', 'picked_up') THEN v_allowed := true;
  ELSIF v_task.status = 'en_route_pickup' AND p_next_status = 'picked_up' THEN v_allowed := true;
  ELSIF v_task.status = 'picked_up' AND p_next_status IN ('out_for_delivery', 'delivered') THEN v_allowed := true;
  ELSIF v_task.status = 'out_for_delivery' AND p_next_status = 'delivered' THEN v_allowed := true;
  END IF;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Invalid volunteer task transition from % to %.', v_task.status, p_next_status;
  END IF;

  UPDATE public.volunteer_tasks
  SET status = p_next_status,
      picked_up_at = CASE WHEN p_next_status = 'picked_up' THEN NOW() ELSE picked_up_at END,
      out_for_delivery_at = CASE WHEN p_next_status = 'out_for_delivery' THEN NOW() ELSE out_for_delivery_at END,
      delivered_at = CASE WHEN p_next_status = 'delivered' THEN NOW() ELSE delivered_at END,
      delivery_proof_url = COALESCE(NULLIF(p_proof_url, ''), delivery_proof_url)
  WHERE id = p_task_id
  RETURNING * INTO v_task;

  SELECT * INTO v_donation FROM public.donations WHERE id = v_task.donation_id FOR UPDATE;
  v_has_donation := FOUND;

  IF v_task.request_id IS NOT NULL THEN
    SELECT fr.id, fr.requester_id
    INTO v_req_id, v_req_requester_id
    FROM public.food_requests fr
    WHERE fr.id = v_task.request_id;
  END IF;

  IF p_next_status = 'picked_up' AND v_has_donation THEN
    IF v_donation.status = 'accepted' THEN
      UPDATE public.donations SET status = 'picked_up' WHERE id = v_donation.id;
    END IF;
    IF v_req_id IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, title, message, type, link)
      VALUES (v_req_requester_id, 'Food Collected!', '"' || v_donation.food_name || '" has been collected by the volunteer.', 'pickup', '/dashboard');
    END IF;
  ELSIF p_next_status = 'out_for_delivery' AND v_has_donation AND v_req_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (
      v_req_requester_id,
      'Out for Delivery',
      '"' || v_donation.food_name || '" is out for delivery. '
        || CASE
             WHEN v_task.estimated_minutes_min IS NOT NULL AND v_task.estimated_minutes_max IS NOT NULL
               THEN 'Approx. ' || v_task.estimated_minutes_min || '–' || v_task.estimated_minutes_max || ' mins.'
             ELSE 'Delivery time estimate unavailable; track live stage updates in your Dashboard.'
           END,
      'pickup',
      '/dashboard'
    );
  ELSIF p_next_status = 'delivered' THEN
    INSERT INTO public.deliveries (task_id, donation_id, volunteer_id, recipient_id, proof_photo_url)
    VALUES (v_task.id, v_task.donation_id, COALESCE(v_task.volunteer_id, v_uid), v_req_requester_id, v_task.delivery_proof_url)
    ON CONFLICT (task_id) DO NOTHING;

    IF v_has_donation AND v_donation.status IN ('accepted', 'picked_up') THEN
      UPDATE public.donations SET status = 'delivered' WHERE id = v_donation.id;
    END IF;

    IF v_req_id IS NOT NULL THEN
      UPDATE public.food_requests SET status = 'fulfilled', updated_at = NOW() WHERE id = v_req_id;
      IF v_has_donation THEN
        INSERT INTO public.notifications (user_id, title, message, type, link)
        VALUES (v_req_requester_id, 'Meal Delivered — Confirm Receipt', '"' || v_donation.food_name || '" has been delivered. Please confirm receipt in your Dashboard.', 'delivered', '/dashboard');
      END IF;
    END IF;

    INSERT INTO public.rewards_ledger (user_id, points, reason, source_type, source_id)
    VALUES (
      COALESCE(v_task.volunteer_id, v_uid),
      v_task.reward_points,
      'Completed rescue delivery: ' || COALESCE(v_donation.food_name, 'Food Rescue'),
      'volunteer_delivery',
      v_task.id
    )
    ON CONFLICT (user_id, source_type, source_id) DO NOTHING
    RETURNING id INTO v_ledger_id;

    IF v_ledger_id IS NOT NULL THEN
      INSERT INTO private_internal.authorized_profile_reward_updates (txid, user_id, points_delta, allow_streak)
      VALUES (txid_current(), COALESCE(v_task.volunteer_id, v_uid), v_task.reward_points, false);

      UPDATE public.profiles
      SET reward_points = reward_points + v_task.reward_points
      WHERE id = COALESCE(v_task.volunteer_id, v_uid);

      INSERT INTO public.notifications (user_id, title, message, type, link)
      VALUES (
        COALESCE(v_task.volunteer_id, v_uid),
        'Delivery Completed & Points Earned!',
        'You earned +' || v_task.reward_points || ' points for delivering "' || COALESCE(v_donation.food_name, 'Food Rescue') || '".',
        'reward',
        '/rewards'
      );
    END IF;
  END IF;

  RETURN v_task;
END;
$$;

-- F. Complete direct handover (for donor_delivery, self_pickup, ngo_collection)
CREATE OR REPLACE FUNCTION public.complete_direct_delivery(p_donation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_actor public.profiles;
  v_donation public.donations;
  v_req_id UUID;
  v_req_requester_id UUID;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_actor.is_suspended THEN
    RAISE EXCEPTION 'Account is inactive or suspended.';
  END IF;
  IF v_actor.role NOT IN ('restaurant', 'hotel', 'ngo', 'individual_donor', 'recipient', 'admin') THEN
    RAISE EXCEPTION 'Your role is not permitted to confirm direct delivery.';
  END IF;

  SELECT * INTO v_donation FROM public.donations WHERE id = p_donation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Donation not found.'; END IF;

  IF v_donation.delivery_method = 'volunteer_delivery' AND v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Volunteer deliveries must be completed through the assigned volunteer delivery workflow.';
  END IF;

  SELECT fr.id, fr.requester_id
  INTO v_req_id, v_req_requester_id
  FROM public.food_requests fr
  WHERE fr.donation_id = p_donation_id AND fr.status = 'accepted'
  ORDER BY fr.created_at ASC
  LIMIT 1;

  IF v_actor.role <> 'admin'
     AND v_donation.donor_id IS DISTINCT FROM v_uid
     AND v_req_requester_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Only stakeholders or Super Admin can confirm direct delivery.';
  END IF;

  IF v_donation.status NOT IN ('accepted', 'picked_up') THEN
    RAISE EXCEPTION 'Donation must be accepted before completing delivery.';
  END IF;

  UPDATE public.donations
  SET status = 'delivered',
      recipient_confirmed_at = CASE WHEN v_req_requester_id = v_uid THEN NOW() ELSE recipient_confirmed_at END
  WHERE id = p_donation_id;

  IF v_req_id IS NOT NULL THEN
    UPDATE public.food_requests SET status = 'fulfilled', updated_at = NOW() WHERE id = v_req_id;
  END IF;
END;
$$;

-- G. Recipient / NGO confirms receipt of delivered meal
CREATE OR REPLACE FUNCTION public.confirm_recipient_receipt(p_donation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_donation public.donations;
  v_req_id UUID;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid AND is_suspended = true) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Suspended accounts cannot confirm receipt.';
  END IF;

  SELECT * INTO v_donation FROM public.donations WHERE id = p_donation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Donation not found.';
  END IF;

  IF v_donation.status <> 'delivered' THEN
    RAISE EXCEPTION 'Receipt can only be confirmed after the donation has been delivered (current status: %).', v_donation.status;
  END IF;

  IF v_donation.delivery_method = 'volunteer_delivery'
     AND NOT EXISTS (SELECT 1 FROM public.deliveries del WHERE del.donation_id = p_donation_id)
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Delivery confirmation record not found for this volunteer delivery.';
  END IF;

  SELECT fr.id INTO v_req_id
  FROM public.food_requests fr
  WHERE fr.donation_id = p_donation_id
    AND fr.requester_id = v_uid
    AND fr.status IN ('accepted', 'fulfilled')
  LIMIT 1;

  IF v_req_id IS NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only the accepted recipient/NGO can confirm receipt.';
  END IF;

  UPDATE public.donations
  SET recipient_confirmed_at = COALESCE(recipient_confirmed_at, NOW())
  WHERE id = p_donation_id;

  UPDATE public.deliveries
  SET recipient_confirmed_at = COALESCE(recipient_confirmed_at, NOW())
  WHERE donation_id = p_donation_id;

  IF v_req_id IS NOT NULL THEN
    UPDATE public.food_requests
    SET status = 'fulfilled', updated_at = NOW()
    WHERE id = v_req_id AND status = 'accepted';
  END IF;
END;
$$;

-- H. Idempotent Admin Organisation Verification (prevents duplicate approvals/audit logs/notifications)
CREATE OR REPLACE FUNCTION public.admin_verify_organisation(
  p_org_id UUID,
  p_status TEXT,
  p_admin_notes TEXT DEFAULT NULL
)
RETURNS public.organisations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_org public.organisations;
  v_actor public.profiles;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Super Admin access required.';
  END IF;
  IF p_status NOT IN ('pending', 'verified', 'rejected', 'info_requested') THEN
    RAISE EXCEPTION 'Invalid organisation status.';
  END IF;

  SELECT * INTO v_org FROM public.organisations WHERE id = p_org_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Organisation not found.'; END IF;

  -- Prevent duplicate approval/rejection events
  IF v_org.verified_status = p_status AND COALESCE(v_org.admin_notes, '') = COALESCE(p_admin_notes, '') THEN
    RETURN v_org;
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_uid;

  UPDATE public.organisations
  SET verified_status = p_status,
      admin_notes = COALESCE(NULLIF(trim(COALESCE(p_admin_notes, '')), ''), admin_notes),
      verified_by = CASE WHEN p_status = 'verified' THEN v_uid ELSE verified_by END,
      verified_at = CASE WHEN p_status = 'verified' THEN NOW() ELSE verified_at END
  WHERE id = p_org_id
  RETURNING * INTO v_org;

  IF p_status = 'verified' THEN
    UPDATE public.profiles SET is_verified = true WHERE id = v_org.owner_id;
  END IF;

  INSERT INTO public.notifications (user_id, title, message, type, link)
  VALUES (
    v_org.owner_id,
    'Organisation Application: ' || upper(replace(p_status, '_', ' ')),
    COALESCE(NULLIF(trim(COALESCE(p_admin_notes, '')), ''), 'Your organisation "' || v_org.name || '" status is now ' || p_status || '.'),
    'approval',
    '/dashboard'
  );

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    'ORG_' || upper(p_status),
    'organisation',
    p_org_id::text,
    jsonb_build_object(
      'summary', COALESCE(v_actor.full_name, 'Super Admin') || ' marked organisation "' || v_org.name || '" (' || v_org.city || ') as ' || p_status,
      'organisation_name', v_org.name,
      'city', v_org.city,
      'status', p_status
    )
  );

  RETURN v_org;
END;
$$;

-- I. Duplicate-safe Community post likes table & toggle RPC
CREATE TABLE IF NOT EXISTS public.community_post_likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT community_post_likes_unique UNIQUE (post_id, user_id)
);

ALTER TABLE public.community_post_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view community post likes" ON public.community_post_likes;
DROP POLICY IF EXISTS "Users can view own community post likes" ON public.community_post_likes;
CREATE POLICY "Users can view own community post likes" ON public.community_post_likes
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Extend guard_community_post_fields() so non-admins always start with likes_count = 0 on INSERT
-- and authors cannot directly alter likes_count on UPDATE
CREATE OR REPLACE FUNCTION public.guard_community_post_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_like_auth_id UUID;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT public.is_admin() THEN
      IF NEW.category = 'announcement' THEN
        RAISE EXCEPTION 'Only administrators can publish official announcements.';
      END IF;
      NEW.likes_count := 0;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NOT public.is_admin() THEN
    IF NEW.is_pinned IS DISTINCT FROM OLD.is_pinned
       OR NEW.is_hidden IS DISTINCT FROM OLD.is_hidden THEN
      RAISE EXCEPTION 'Only administrators can modify pinned or hidden status on community posts.';
    END IF;
    IF NEW.author_id IS DISTINCT FROM OLD.author_id THEN
      RAISE EXCEPTION 'Post author cannot be changed.';
    END IF;
    IF NEW.category = 'announcement' AND OLD.category <> 'announcement' THEN
      RAISE EXCEPTION 'Only administrators can publish official announcements.';
    END IF;
    IF NEW.likes_count IS DISTINCT FROM OLD.likes_count THEN
      DELETE FROM private_internal.authorized_community_like_updates l
      WHERE l.id = (
        SELECT candidate.id
        FROM private_internal.authorized_community_like_updates candidate
        WHERE candidate.txid = txid_current()
          AND candidate.post_id = NEW.id
        ORDER BY candidate.created_at ASC
        LIMIT 1
      )
      RETURNING l.id INTO v_like_auth_id;

      IF v_like_auth_id IS NULL THEN
        RAISE EXCEPTION 'Post like counts can only be updated through the community like action.';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_community_post_fields ON public.community_posts;
CREATE TRIGGER trg_guard_community_post_fields
  BEFORE INSERT OR UPDATE ON public.community_posts
  FOR EACH ROW EXECUTE FUNCTION public.guard_community_post_fields();

CREATE OR REPLACE FUNCTION public.toggle_community_like(p_post_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_post public.community_posts;
  v_deleted_id UUID;
  v_likes INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid AND is_suspended = true) THEN
    RAISE EXCEPTION 'Suspended accounts cannot interact with community posts.';
  END IF;

  SELECT * INTO v_post
  FROM public.community_posts
  WHERE id = p_post_id AND is_hidden = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Community post not found or hidden.';
  END IF;

  DELETE FROM public.community_post_likes
  WHERE post_id = p_post_id AND user_id = v_uid
  RETURNING id INTO v_deleted_id;

  IF v_deleted_id IS NULL THEN
    INSERT INTO public.community_post_likes (post_id, user_id)
    VALUES (p_post_id, v_uid)
    ON CONFLICT (post_id, user_id) DO NOTHING;
  END IF;

  SELECT COUNT(*)::integer INTO v_likes
  FROM public.community_post_likes
  WHERE post_id = p_post_id;

  IF v_likes IS DISTINCT FROM v_post.likes_count THEN
    INSERT INTO private_internal.authorized_community_like_updates (txid, post_id)
    VALUES (txid_current(), p_post_id);

    UPDATE public.community_posts
    SET likes_count = v_likes
    WHERE id = p_post_id;
  END IF;

  RETURN v_likes;
END;
$$;

-- J. Public Certificate Verification RPC (exposes only non-private certificate info)
CREATE OR REPLACE FUNCTION public.verify_certificate(p_cert_number TEXT)
RETURNS TABLE (
  certificate_number TEXT,
  recipient_name TEXT,
  recipient_role_template TEXT,
  food_name TEXT,
  servings INTEGER,
  quantity_kg NUMERIC,
  issued_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.certificate_number,
    p.full_name AS recipient_name,
    c.recipient_role_template,
    COALESCE(d.food_name, 'Verified Surplus Food Rescue') AS food_name,
    c.servings,
    c.quantity_kg,
    c.issued_at
  FROM public.certificates c
  JOIN public.profiles p ON p.id = c.user_id
  LEFT JOIN public.donations d ON d.id = c.donation_id
  WHERE upper(c.certificate_number) = upper(trim(p_cert_number))
  LIMIT 1;
$$;

-- 7. Explicit execution permissions for all SECURITY DEFINER functions & RPCs (migrations 001–005)
-- Trigger functions (never directly callable via RPC)
REVOKE ALL ON FUNCTION public.guard_profile_role() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_donation_status_transition() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_donation_delivered() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_organisation_verification() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_community_post_fields() FROM PUBLIC, anon, authenticated;

-- RLS helpers
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.is_approved_for_restricted_actions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_approved_for_restricted_actions() TO authenticated;

-- Harden Migration 004 SECURITY DEFINER RPCs as well
REVOKE ALL ON FUNCTION public.complete_initial_profile(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_initial_profile(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_award_points(UUID, INTEGER, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_award_points(UUID, INTEGER, TEXT, UUID) TO authenticated;

-- Migration 005 authenticated-only workflow RPCs
REVOKE ALL ON FUNCTION public.submit_food_request(UUID, INTEGER, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_food_request(UUID, INTEGER, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_food_request(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_food_request(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.process_food_request(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_food_request(UUID, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.claim_volunteer_task(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_volunteer_task(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.advance_volunteer_task(UUID, volunteer_task_status, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.advance_volunteer_task(UUID, volunteer_task_status, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.complete_direct_delivery(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_direct_delivery(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.confirm_recipient_receipt(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_recipient_receipt(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_verify_organisation(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_verify_organisation(UUID, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.toggle_community_like(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_community_like(UUID) TO authenticated;

-- Intentional public certificate verification RPC
REVOKE ALL ON FUNCTION public.verify_certificate(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_certificate(TEXT) TO anon, authenticated;
