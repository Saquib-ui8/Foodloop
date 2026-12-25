-- ============================================================================
-- FOODLOOP — Additive Migration 008 (Revised): Safe Super Admin Deletion
-- Leaves migrations 001–007 untouched and preserves all existing data/RLS.
-- Regular donor deletion permissions (Migration 003) remain unchanged.
-- Ensures completed deliveries, issued certificates, audit logs, and
-- notifications survive when Super Admin deletes any donation.
-- ============================================================================

-- 1. Convert cascading FKs to ON DELETE SET NULL so history survives deletion
--    (PostgreSQL UNIQUE constraints still permit multiple NULL values.)

ALTER TABLE public.certificates
  ALTER COLUMN donation_id DROP NOT NULL;
ALTER TABLE public.certificates
  DROP CONSTRAINT IF EXISTS certificates_donation_id_fkey;
ALTER TABLE public.certificates
  ADD CONSTRAINT certificates_donation_id_fkey
  FOREIGN KEY (donation_id) REFERENCES public.donations(id) ON DELETE SET NULL;

ALTER TABLE public.deliveries
  ALTER COLUMN donation_id DROP NOT NULL,
  ALTER COLUMN task_id DROP NOT NULL;
ALTER TABLE public.deliveries
  DROP CONSTRAINT IF EXISTS deliveries_donation_id_fkey,
  DROP CONSTRAINT IF EXISTS deliveries_task_id_fkey;
ALTER TABLE public.deliveries
  ADD CONSTRAINT deliveries_donation_id_fkey
  FOREIGN KEY (donation_id) REFERENCES public.donations(id) ON DELETE SET NULL,
  ADD CONSTRAINT deliveries_task_id_fkey
  FOREIGN KEY (task_id) REFERENCES public.volunteer_tasks(id) ON DELETE SET NULL;

ALTER TABLE public.volunteer_tasks
  ALTER COLUMN donation_id DROP NOT NULL;
ALTER TABLE public.volunteer_tasks
  DROP CONSTRAINT IF EXISTS volunteer_tasks_donation_id_fkey;
ALTER TABLE public.volunteer_tasks
  ADD CONSTRAINT volunteer_tasks_donation_id_fkey
  FOREIGN KEY (donation_id) REFERENCES public.donations(id) ON DELETE SET NULL;

ALTER TABLE public.food_requests
  ALTER COLUMN donation_id DROP NOT NULL;
ALTER TABLE public.food_requests
  DROP CONSTRAINT IF EXISTS food_requests_donation_id_fkey;
ALTER TABLE public.food_requests
  ADD CONSTRAINT food_requests_donation_id_fkey
  FOREIGN KEY (donation_id) REFERENCES public.donations(id) ON DELETE SET NULL;

-- 2. Direct Super Admin DELETE RLS policy intentionally omitted:
--    All Super Admin deletions must go through public.admin_delete_donation(UUID)
--    so audit logging, notifications, and safe cancellation cannot be bypassed.
--    Regular donor DELETE RLS policy ("Donors can delete own editable donations"
--    from Migration 003) remains intact.
DROP POLICY IF EXISTS "Super Admin can delete any donation" ON public.donations;

-- 3. Safe atomic Super Admin deletion RPC:
--    - Cancels active linked requests and delivery tasks
--    - Preserves completed deliveries, issued certificates, request/task history
--    - Snapshots donation_status_history into audit_logs before deleting donation
--    - Notifies donor, accepted requester, and assigned volunteer
CREATE OR REPLACE FUNCTION public.admin_delete_donation(p_donation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_donation public.donations;
  v_req_count INTEGER := 0;
  v_task_count INTEGER := 0;
  v_delivery_count INTEGER := 0;
  v_cert_count INTEGER := 0;
  v_status_history JSONB := '[]'::jsonb;
  v_requester_id UUID;
  v_volunteer_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Super Admin access required to delete arbitrary donations.';
  END IF;

  SELECT * INTO v_donation
  FROM public.donations
  WHERE id = p_donation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Donation not found.';
  END IF;

  SELECT COUNT(*)::integer INTO v_req_count
  FROM public.food_requests WHERE donation_id = p_donation_id;

  SELECT COUNT(*)::integer INTO v_task_count
  FROM public.volunteer_tasks WHERE donation_id = p_donation_id;

  SELECT COUNT(*)::integer INTO v_delivery_count
  FROM public.deliveries WHERE donation_id = p_donation_id;

  SELECT COUNT(*)::integer INTO v_cert_count
  FROM public.certificates WHERE donation_id = p_donation_id;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'from_status', h.from_status,
        'to_status', h.to_status,
        'changed_by', h.changed_by,
        'created_at', h.created_at
      )
      ORDER BY h.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_status_history
  FROM public.donation_status_history h
  WHERE h.donation_id = p_donation_id;

  SELECT fr.requester_id INTO v_requester_id
  FROM public.food_requests fr
  WHERE fr.donation_id = p_donation_id
    AND fr.status = 'accepted'
  LIMIT 1;

  SELECT vt.volunteer_id INTO v_volunteer_id
  FROM public.volunteer_tasks vt
  WHERE vt.donation_id = p_donation_id
    AND vt.volunteer_id IS NOT NULL
    AND vt.status IN ('assigned', 'en_route_pickup', 'picked_up', 'out_for_delivery')
  LIMIT 1;

  -- Cancel active linked requests (leave fulfilled/rejected/cancelled intact)
  UPDATE public.food_requests
  SET status = 'cancelled', updated_at = NOW()
  WHERE donation_id = p_donation_id
    AND status IN ('pending', 'accepted');

  -- Cancel active linked volunteer tasks (leave delivered/cancelled intact)
  UPDATE public.volunteer_tasks
  SET status = 'cancelled'
  WHERE donation_id = p_donation_id
    AND status IN ('open', 'assigned', 'en_route_pickup', 'picked_up', 'out_for_delivery');

  -- Preserve audit log + full status history snapshot
  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    'DONATION_DELETED_BY_ADMIN',
    'donation',
    p_donation_id::text,
    jsonb_build_object(
      'summary', 'Super Admin deleted donation "' || v_donation.food_name || '" (status: ' || v_donation.status || ')',
      'food_name', v_donation.food_name,
      'donor_id', v_donation.donor_id,
      'previous_status', v_donation.status,
      'linked_requests_count', v_req_count,
      'linked_tasks_count', v_task_count,
      'preserved_deliveries_count', v_delivery_count,
      'preserved_certificates_count', v_cert_count,
      'status_history', v_status_history
    )
  );

  -- Notify affected stakeholders
  IF v_donation.donor_id IS DISTINCT FROM v_uid THEN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (
      v_donation.donor_id,
      'Donation Removed by Admin',
      'Your donation "' || v_donation.food_name || '" was removed by the Super Admin.',
      'system',
      '/dashboard'
    );
  END IF;

  IF v_requester_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (
      v_requester_id,
      'Accepted Request Cancelled',
      'The donation "' || v_donation.food_name || '" was removed by the Super Admin.',
      'system',
      '/find-food'
    );
  END IF;

  IF v_volunteer_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (
      v_volunteer_id,
      'Delivery Assignment Cancelled',
      'The delivery task for "' || v_donation.food_name || '" was removed by the Super Admin.',
      'system',
      '/volunteer'
    );
  END IF;

  -- Deletes only the donation (and cascades donation_status_history, now snapshotted above).
  -- certificates, deliveries, volunteer_tasks, and food_requests have donation_id set to NULL.
  DELETE FROM public.donations WHERE id = p_donation_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_donation(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_donation(UUID) TO authenticated;
