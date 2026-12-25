-- ============================================================================
-- FOODLOOP — Safe Upgrade Migration 004 (Security-Hardened)
-- Preserves all existing tables, records, and Super Admin accounts.
-- Adds: 13-language support, preferences, streaks, Google OAuth onboarding,
--       Organisation Approval enforcement in RLS, Delivery ETA & Proof,
--       FoodLoop Community, Platform Settings, and Super Admin powers.
-- ============================================================================

-- 1. Expand volunteer_task_status enum with 'out_for_delivery'
ALTER TYPE volunteer_task_status ADD VALUE IF NOT EXISTS 'out_for_delivery' AFTER 'picked_up';

-- 2. Safely extend profiles table
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_language_preference_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_language_preference_check
  CHECK (language_preference IN ('en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te', 'kn', 'ml', 'pa', 'ur', 'or', 'as'));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS theme_preference TEXT NOT NULL DEFAULT 'light' CHECK (theme_preference IN ('light', 'dark')),
  ADD COLUMN IF NOT EXISTS notify_email BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_realtime BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS streak_days INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_donation_date DATE,
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT true;

-- 3. Safely extend organisations approval workflow
ALTER TABLE public.organisations
  DROP CONSTRAINT IF EXISTS organisations_verified_status_check;

ALTER TABLE public.organisations
  ADD CONSTRAINT organisations_verified_status_check
  CHECK (verified_status IN ('pending', 'verified', 'rejected', 'info_requested'));

ALTER TABLE public.organisations
  ADD COLUMN IF NOT EXISTS admin_notes TEXT;

-- Prevent organisation owners from self-approving or altering verification metadata
CREATE OR REPLACE FUNCTION public.guard_organisation_verification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT public.is_admin() THEN
      NEW.verified_status := 'pending';
      NEW.verified_by := NULL;
      NEW.verified_at := NULL;
      NEW.admin_notes := NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NOT public.is_admin() THEN
      IF NEW.verified_status IS DISTINCT FROM OLD.verified_status
         OR NEW.verified_by IS DISTINCT FROM OLD.verified_by
         OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
         OR NEW.admin_notes IS DISTINCT FROM OLD.admin_notes
         OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
        RAISE EXCEPTION 'Only administrators can modify organisation verification status.';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_organisation_verification ON public.organisations;
CREATE TRIGGER trg_guard_organisation_verification
  BEFORE INSERT OR UPDATE ON public.organisations
  FOR EACH ROW EXECUTE FUNCTION public.guard_organisation_verification();

-- 4. Safely extend volunteer_tasks with honest ETA fields & delivery proof
ALTER TABLE public.volunteer_tasks
  ADD COLUMN IF NOT EXISTS estimated_minutes_min INTEGER,
  ADD COLUMN IF NOT EXISTS estimated_minutes_max INTEGER,
  ADD COLUMN IF NOT EXISTS estimated_arrival_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS out_for_delivery_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivery_proof_url TEXT;

-- 5. Community Posts & Comments
CREATE TABLE IF NOT EXISTS public.community_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) >= 2),
  content TEXT NOT NULL CHECK (char_length(content) >= 2),
  category TEXT NOT NULL DEFAULT 'story' CHECK (category IN ('story', 'achievement', 'milestone', 'announcement')),
  photo_url TEXT,
  likes_count INTEGER NOT NULL DEFAULT 0,
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  is_hidden BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.community_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(content) >= 1),
  is_hidden BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_settings (
  id TEXT PRIMARY KEY,
  setting_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES public.profiles(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.platform_settings (id, setting_value)
VALUES ('general', '{"require_org_approval": true, "auto_flag_servings_threshold": 400, "community_enabled": true}'::jsonb)
ON CONFLICT (id) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_community_posts_created ON public.community_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_comments_post ON public.community_comments(post_id, created_at ASC);

-- Guard administrative fields on community_posts against non-admin updates
CREATE OR REPLACE FUNCTION public.guard_community_post_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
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
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_community_post_fields ON public.community_posts;
CREATE TRIGGER trg_guard_community_post_fields
  BEFORE UPDATE ON public.community_posts
  FOR EACH ROW EXECUTE FUNCTION public.guard_community_post_fields();

-- 6. RLS & Security Helpers
CREATE OR REPLACE FUNCTION public.is_approved_for_restricted_actions()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_suspended = false
      AND (
        p.role IN ('admin', 'individual_donor', 'recipient', 'volunteer')
        OR (
          p.role IN ('restaurant', 'hotel', 'ngo')
          AND EXISTS (
            SELECT 1 FROM public.organisations o
            WHERE o.owner_id = auth.uid() AND o.verified_status = 'verified'
          )
        )
      )
  );
$$;

-- Update guard_profile_role to allow safe one-time onboarding completion via RPC while blocking privilege escalation
CREATE OR REPLACE FUNCTION public.guard_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
      IF NEW.role <> OLD.role THEN
        IF current_setting('app.allow_onboarding_role', true) = 'true'
           AND OLD.role <> 'admin'
           AND NEW.role IN ('restaurant', 'hotel', 'ngo', 'volunteer', 'individual_donor', 'recipient')
           AND OLD.onboarding_completed = false THEN
          NULL; -- Permitted one-time Google OAuth role selection
        ELSE
          RAISE EXCEPTION 'Only administrators can change account roles.';
        END IF;
      END IF;
      IF OLD.onboarding_completed = true AND NEW.onboarding_completed = false THEN
        RAISE EXCEPTION 'Onboarding status cannot be reverted.';
      END IF;
      IF NEW.is_suspended <> OLD.is_suspended OR NEW.is_verified <> OLD.is_verified THEN
        RAISE EXCEPTION 'Only administrators can change verification or suspension status.';
      END IF;
      IF NEW.reward_points <> OLD.reward_points OR NEW.streak_days IS DISTINCT FROM OLD.streak_days THEN
        RAISE EXCEPTION 'Reward points and streaks can only be updated by verified system actions.';
      END IF;
    END IF;
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

-- Update handle_new_user() to mark OAuth/first-time users with onboarding_completed = false when role/location not set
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
  has_explicit_role BOOLEAN;
BEGIN
  requested_role := NEW.raw_user_meta_data->>'role';
  has_explicit_role := requested_role IN ('restaurant', 'hotel', 'ngo', 'volunteer', 'individual_donor', 'recipient');

  IF has_explicit_role THEN
    safe_role := requested_role::user_role;
  ELSE
    safe_role := 'individual_donor'::user_role;
  END IF;

  INSERT INTO public.profiles (
    id, full_name, email, phone, role, location, city, language_preference, avatar_url, onboarding_completed
  )
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
      NULLIF(NEW.raw_user_meta_data->>'name', ''),
      split_part(NEW.email, '@', 1)
    ),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    safe_role,
    COALESCE(NEW.raw_user_meta_data->>'location', ''),
    COALESCE(NEW.raw_user_meta_data->>'city', ''),
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'language_preference', ''), 'en'),
    NEW.raw_user_meta_data->>'avatar_url',
    has_explicit_role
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

-- Safe RPC for first-time Google OAuth users to pick their role & organisation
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

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found.';
  END IF;

  IF v_profile.role = 'admin' THEN
    RAISE EXCEPTION 'Admin profile cannot be modified via onboarding.';
  END IF;

  IF v_profile.onboarding_completed = true THEN
    RAISE EXCEPTION 'Initial profile onboarding is already completed.';
  END IF;

  PERFORM set_config('app.allow_onboarding_role', 'true', true);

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

-- Super Admin helper RPC: awards points ONLY when a new rewards_ledger entry is inserted
CREATE OR REPLACE FUNCTION public.admin_award_points(
  p_user_id UUID,
  p_points INTEGER,
  p_reason TEXT,
  p_source_id UUID DEFAULT gen_random_uuid()
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ledger_id UUID;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Super Admin access required.';
  END IF;
  IF p_points <= 0 THEN
    RAISE EXCEPTION 'Points must be positive.';
  END IF;

  INSERT INTO public.rewards_ledger (user_id, points, reason, source_type, source_id)
  VALUES (p_user_id, p_points, p_reason, 'milestone_bonus', p_source_id)
  ON CONFLICT (user_id, source_type, source_id) DO NOTHING
  RETURNING id INTO v_ledger_id;

  IF v_ledger_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.profiles
  SET reward_points = reward_points + p_points
  WHERE id = p_user_id;

  INSERT INTO public.notifications (user_id, title, message, type, link)
  VALUES (
    p_user_id,
    'Bonus Reward Points Awarded!',
    p_reason || ' (+' || p_points || ' pts)',
    'reward',
    '/rewards'
  );
END;
$$;

-- 7. Update RLS Policies for Organisation Approval, Notifications & Super Admin Access
DROP POLICY IF EXISTS "Donors can create donations" ON public.donations;
DROP POLICY IF EXISTS "Donors and approved orgs can create donations" ON public.donations;
CREATE POLICY "Donors and approved orgs can create donations" ON public.donations
  FOR INSERT WITH CHECK (
    auth.uid() = donor_id
    AND public.is_approved_for_restricted_actions()
    AND (status IN ('draft', 'pending_verification', 'available') OR public.is_admin())
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_suspended = false
        AND p.role IN ('restaurant', 'hotel', 'individual_donor', 'ngo', 'admin')
    )
  );

DROP POLICY IF EXISTS "Recipients and NGOs can request available food" ON public.food_requests;
DROP POLICY IF EXISTS "Approved NGOs, recipients, and admin can request food" ON public.food_requests;
CREATE POLICY "Approved NGOs, recipients, and admin can request food" ON public.food_requests
  FOR INSERT WITH CHECK (
    auth.uid() = requester_id
    AND public.is_approved_for_restricted_actions()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_suspended = false AND p.role IN ('ngo', 'recipient', 'admin')
    )
    AND EXISTS (
      SELECT 1 FROM public.donations d
      WHERE d.id = donation_id AND d.status = 'available' AND d.best_before > NOW() AND d.donor_id <> auth.uid()
    )
  );

DROP POLICY IF EXISTS "Volunteers can claim or update assigned tasks" ON public.volunteer_tasks;
DROP POLICY IF EXISTS "Volunteers and admin can claim or update tasks" ON public.volunteer_tasks;
CREATE POLICY "Volunteers and admin can claim or update tasks" ON public.volunteer_tasks
  FOR UPDATE
  USING (
    (
      volunteer_id IS NULL
      AND status = 'open'
      AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.role IN ('volunteer', 'admin') AND p.is_suspended = false
      )
    )
    OR volunteer_id = auth.uid()
    OR public.is_admin()
  )
  WITH CHECK (
    public.is_admin()
    OR (
      volunteer_id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.role = 'volunteer' AND p.is_suspended = false
      )
    )
  );

DROP POLICY IF EXISTS "Volunteers can insert own delivery confirmation" ON public.deliveries;
DROP POLICY IF EXISTS "Volunteers or admin can insert delivery confirmation" ON public.deliveries;
CREATE POLICY "Volunteers or admin can insert delivery confirmation" ON public.deliveries
  FOR INSERT WITH CHECK (auth.uid() = volunteer_id OR public.is_admin());

-- Allow Super Admin to insert certificates
DROP POLICY IF EXISTS "Admins can insert certificates" ON public.certificates;
CREATE POLICY "Admins can insert certificates" ON public.certificates
  FOR INSERT WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Users view own certificates" ON public.certificates;
CREATE POLICY "Users view own certificates" ON public.certificates
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

-- Restrict notifications INSERT so users cannot forge notifications for arbitrary users
DROP POLICY IF EXISTS "Stakeholders can create notifications" ON public.notifications;
DROP POLICY IF EXISTS "Authenticated users can create notifications" ON public.notifications;
DROP POLICY IF EXISTS "Only admins or valid workflow stakeholders can create notifications" ON public.notifications;
CREATE POLICY "Only admins or valid workflow stakeholders can create notifications" ON public.notifications
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR user_id = auth.uid()
    OR (
      type = 'request'
      AND EXISTS (
        SELECT 1
        FROM public.food_requests fr
        JOIN public.donations d ON d.id = fr.donation_id
        WHERE fr.requester_id = auth.uid()
          AND d.donor_id = notifications.user_id
      )
    )
    OR (
      type IN ('accepted', 'system')
      AND EXISTS (
        SELECT 1
        FROM public.food_requests fr
        JOIN public.donations d ON d.id = fr.donation_id
        WHERE d.donor_id = auth.uid()
          AND fr.requester_id = notifications.user_id
      )
    )
  );

-- Community RLS
ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read visible community posts" ON public.community_posts;
CREATE POLICY "Anyone can read visible community posts" ON public.community_posts
  FOR SELECT USING (is_hidden = false OR author_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Authenticated users can create community posts" ON public.community_posts;
CREATE POLICY "Authenticated users can create community posts" ON public.community_posts
  FOR INSERT WITH CHECK (
    auth.uid() = author_id
    AND (
      public.is_admin()
      OR (is_pinned = false AND is_hidden = false AND category <> 'announcement')
    )
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_suspended = false)
  );

DROP POLICY IF EXISTS "Authors or admins can update community posts" ON public.community_posts;
CREATE POLICY "Authors or admins can update community posts" ON public.community_posts
  FOR UPDATE
  USING (author_id = auth.uid() OR public.is_admin())
  WITH CHECK (
    public.is_admin()
    OR (author_id = auth.uid() AND category <> 'announcement')
  );

DROP POLICY IF EXISTS "Authors or admins can delete community posts" ON public.community_posts;
CREATE POLICY "Authors or admins can delete community posts" ON public.community_posts
  FOR DELETE USING (author_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Anyone can read visible comments" ON public.community_comments;
CREATE POLICY "Anyone can read visible comments" ON public.community_comments
  FOR SELECT USING (is_hidden = false OR author_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Authenticated users can add comments" ON public.community_comments;
CREATE POLICY "Authenticated users can add comments" ON public.community_comments
  FOR INSERT WITH CHECK (
    auth.uid() = author_id
    AND (is_hidden = false OR public.is_admin())
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_suspended = false)
  );

DROP POLICY IF EXISTS "Only admins can update comments" ON public.community_comments;
CREATE POLICY "Only admins can update comments" ON public.community_comments
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Authors or admins can delete comments" ON public.community_comments;
CREATE POLICY "Authors or admins can delete comments" ON public.community_comments
  FOR DELETE USING (author_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Platform settings readable by authenticated" ON public.platform_settings;
DROP POLICY IF EXISTS "Platform settings readable by all" ON public.platform_settings;
CREATE POLICY "Platform settings readable by all" ON public.platform_settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Only admins manage platform settings" ON public.platform_settings;
CREATE POLICY "Only admins manage platform settings" ON public.platform_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Grants for new tables & functions
GRANT SELECT ON public.community_posts, public.community_comments, public.platform_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.community_posts, public.community_comments TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.platform_settings TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_initial_profile(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_award_points(UUID, INTEGER, TEXT, UUID) TO authenticated;
