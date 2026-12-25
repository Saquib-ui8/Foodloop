-- ============================================================================
-- FOODLOOP — Additive Migration 007: Persist & Transfer Exact Coordinates
-- Leaves migrations 001–006 untouched and preserves all existing data/RLS.
-- Updates submit_food_request() to accept optional delivery_lat/delivery_lng
-- and process_food_request() to copy pickup_lat/lng + delivery_lat/lng into
-- public.volunteer_tasks when creating a volunteer delivery task.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.submit_food_request(
  p_donation_id UUID,
  p_servings INTEGER,
  p_notes TEXT,
  p_delivery_method TEXT DEFAULT 'volunteer_delivery',
  p_delivery_lat DOUBLE PRECISION DEFAULT NULL,
  p_delivery_lng DOUBLE PRECISION DEFAULT NULL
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
        delivery_lat = p_delivery_lat,
        delivery_lng = p_delivery_lng,
        status = 'pending',
        updated_at = NOW()
    WHERE id = v_existing.id
    RETURNING * INTO v_req;
  ELSE
    INSERT INTO public.food_requests (
      donation_id, requester_id, servings_requested, pickup_notes, delivery_method, delivery_lat, delivery_lng
    )
    VALUES (
      p_donation_id,
      v_uid,
      GREATEST(1, LEAST(p_servings, v_donation.servings)),
      COALESCE(trim(p_notes), ''),
      v_method,
      p_delivery_lat,
      p_delivery_lng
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

REVOKE ALL ON FUNCTION public.submit_food_request(UUID, INTEGER, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_food_request(UUID, INTEGER, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION) TO authenticated;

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
        pickup_lat, pickup_lng, delivery_lat, delivery_lng,
        distance_km, estimated_minutes_min, estimated_minutes_max, estimated_arrival_at,
        status, reward_points
      )
      VALUES (
        v_donation.id,
        v_req.id,
        v_donation.pickup_address || ', ' || v_donation.city,
        COALESCE(NULLIF(v_req.pickup_notes, ''), COALESCE(v_requester.location, v_donation.city)),
        COALESCE(v_donation.pickup_lat, v_donation.latitude),
        COALESCE(v_donation.pickup_lng, v_donation.longitude),
        v_req.delivery_lat,
        v_req.delivery_lng,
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

REVOKE ALL ON FUNCTION public.process_food_request(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_food_request(UUID, TEXT, TEXT) TO authenticated;
