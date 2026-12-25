-- ============================================================================
-- FOODLOOP — Incremental Fix Migration 002
-- Fixes table-level GRANT privileges for anon/authenticated (with RLS active),
-- adds missing INSERT RLS policy on volunteer_tasks, and creates organisation
-- records in handle_new_user() when email confirmation is enabled.
-- ============================================================================

-- 1. Schema & Table Grants (RLS policies still strictly enforce row access)
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON
  public.profiles,
  public.organisations,
  public.donations,
  public.badges,
  public.user_badges,
  public.reviews,
  public.rewards_ledger
TO anon;

GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Ensure future tables/sequences also work cleanly
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO authenticated;

-- 2. Missing INSERT RLS policy on volunteer_tasks (needed when donor accepts a food request)
DROP POLICY IF EXISTS "Donors or admins can create volunteer tasks" ON public.volunteer_tasks;
CREATE POLICY "Donors or admins can create volunteer tasks" ON public.volunteer_tasks
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.donations d
      WHERE d.id = donation_id AND d.donor_id = auth.uid()
    )
  );

-- 3. Auto-create organisation row in handle_new_user() even when email confirmation is pending
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested_role TEXT;
  safe_role user_role;
  org_name TEXT;
  reg_or_fssai TEXT;
BEGIN
  requested_role := COALESCE(NEW.raw_user_meta_data->>'role', 'individual_donor');
  IF requested_role IN ('restaurant', 'hotel', 'ngo', 'volunteer', 'individual_donor', 'recipient') THEN
    safe_role := requested_role::user_role;
  ELSE
    safe_role := 'individual_donor'::user_role;
  END IF;

  INSERT INTO public.profiles (id, full_name, email, phone, role, location, city, language_preference)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), split_part(NEW.email, '@', 1)),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    safe_role,
    COALESCE(NEW.raw_user_meta_data->>'location', ''),
    COALESCE(NEW.raw_user_meta_data->>'city', ''),
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'language_preference', ''), 'en')
  )
  ON CONFLICT (id) DO NOTHING;

  org_name := NULLIF(NEW.raw_user_meta_data->>'organisation_name', '');
  reg_or_fssai := NULLIF(NEW.raw_user_meta_data->>'fssai_or_reg_no', '');
  IF org_name IS NOT NULL AND safe_role IN ('restaurant', 'hotel', 'ngo') THEN
    INSERT INTO public.organisations (owner_id, name, type, registration_number, fssai_number, address, city)
    VALUES (
      NEW.id,
      org_name,
      safe_role::text,
      CASE WHEN safe_role = 'ngo' THEN reg_or_fssai ELSE NULL END,
      CASE WHEN safe_role <> 'ngo' THEN reg_or_fssai ELSE NULL END,
      COALESCE(NEW.raw_user_meta_data->>'location', ''),
      COALESCE(NEW.raw_user_meta_data->>'city', '')
    );
  END IF;

  RETURN NEW;
END;
$$;
