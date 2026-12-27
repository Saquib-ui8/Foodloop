-- FOODLOOP: Migration 009
-- Restrict private profile access while preserving public profile summaries.

BEGIN;

-- 1. Remove unrestricted public access to the profiles table.
REVOKE SELECT ON public.profiles FROM anon;

-- 2. Replace public access with owner/admin-only access.
DROP POLICY IF EXISTS
  "Public can view non-sensitive profile summary"
  ON public.profiles;

DROP POLICY IF EXISTS
  "Users can view own profile and admins can view all"
  ON public.profiles;

CREATE POLICY
  "Users can view own profile and admins can view all"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  auth.uid() = id OR public.is_admin()
);

-- 3. Create a safe public profile view.
-- This view exposes no email, phone, location, is_suspended or is_verified.
CREATE OR REPLACE VIEW public.public_profiles
WITH (security_barrier = true)
AS
SELECT
  id,
  full_name,
  role,
  city,
  avatar_url,
  created_at,
  reward_points
FROM public.profiles;

-- 4. Allow public access to the safe view only.
GRANT SELECT ON public.public_profiles TO anon, authenticated;

COMMIT;