-- ============================================================================
-- FOODLOOP — Migration 003: Donor Edit & Delete Permissions & RLS
-- Allows donors to delete only their own donations that are NOT completed
-- and do NOT have an active delivery or assigned volunteer task.
-- ============================================================================

GRANT DELETE ON public.donations TO authenticated;

DROP POLICY IF EXISTS "Donors can delete own editable donations" ON public.donations;
CREATE POLICY "Donors can delete own editable donations" ON public.donations
  FOR DELETE USING (
    donor_id = auth.uid()
    AND status NOT IN ('accepted', 'picked_up', 'delivered')
    AND NOT EXISTS (
      SELECT 1 FROM public.volunteer_tasks vt
      WHERE vt.donation_id = id
        AND vt.status IN ('assigned', 'en_route_pickup', 'picked_up', 'delivered')
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.deliveries del
      WHERE del.donation_id = id
    )
  );

-- Allow safety re-verification if an available donation is edited into a flagged state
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
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  IF OLD.status IN ('delivered', 'expired', 'rejected', 'cancelled') THEN
    RAISE EXCEPTION 'Cannot transition donation from terminal status %', OLD.status;
  END IF;

  IF OLD.status = 'draft' AND NEW.status IN ('pending_verification', 'available', 'cancelled') THEN allowed := true;
  ELSIF OLD.status = 'pending_verification' AND NEW.status IN ('available', 'rejected', 'cancelled') THEN allowed := true;
  ELSIF OLD.status = 'available' AND NEW.status IN ('requested', 'pending_verification', 'expired', 'rejected', 'cancelled') THEN allowed := true;
  ELSIF OLD.status = 'requested' AND NEW.status IN ('accepted', 'available', 'rejected', 'cancelled', 'expired') THEN allowed := true;
  ELSIF OLD.status = 'accepted' AND NEW.status IN ('picked_up', 'cancelled', 'expired') THEN allowed := true;
  ELSIF OLD.status = 'picked_up' AND NEW.status IN ('delivered', 'cancelled') THEN allowed := true;
  END IF;

  IF NOT allowed THEN
    RAISE EXCEPTION 'Invalid donation status transition from % to %', OLD.status, NEW.status;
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
