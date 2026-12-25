-- ============================================================================
-- FOODLOOP — Production Supabase PostgreSQL Schema, RLS, Storage & Triggers
-- "Turning Surplus Food Into Smiles."
-- ============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. ENUMS
-- ============================================================================
CREATE TYPE user_role AS ENUM (
  'restaurant',
  'hotel',
  'ngo',
  'volunteer',
  'individual_donor',
  'recipient',
  'admin'
);

CREATE TYPE donation_category AS ENUM (
  'cooked_meals',
  'rice_and_grains',
  'fruits',
  'vegetables',
  'bakery_products',
  'packaged_food',
  'other'
);

CREATE TYPE donation_status AS ENUM (
  'draft',
  'pending_verification',
  'available',
  'requested',
  'accepted',
  'picked_up',
  'delivered',
  'expired',
  'rejected',
  'cancelled'
);

CREATE TYPE request_status AS ENUM (
  'pending',
  'accepted',
  'rejected',
  'cancelled',
  'fulfilled'
);

CREATE TYPE volunteer_task_status AS ENUM (
  'open',
  'assigned',
  'en_route_pickup',
  'picked_up',
  'delivered',
  'cancelled'
);

-- ============================================================================
-- 2. TABLES
-- ============================================================================

-- Profiles (linked to auth.users)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(full_name) >= 2),
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'individual_donor',
  location TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT 'Maharashtra',
  language_preference TEXT NOT NULL DEFAULT 'en' CHECK (language_preference IN ('en', 'hi', 'mr')),
  avatar_url TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT false,
  is_suspended BOOLEAN NOT NULL DEFAULT false,
  reward_points INTEGER NOT NULL DEFAULT 0 CHECK (reward_points >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Organisations (Restaurants, Hotels, NGOs)
CREATE TABLE public.organisations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('restaurant', 'hotel', 'ngo')),
  registration_number TEXT,
  fssai_number TEXT,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  verified_status TEXT NOT NULL DEFAULT 'pending' CHECK (verified_status IN ('pending', 'verified', 'rejected')),
  verified_by UUID REFERENCES public.profiles(id),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Donations
CREATE TABLE public.donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  organisation_id UUID REFERENCES public.organisations(id) ON DELETE SET NULL,
  food_name TEXT NOT NULL CHECK (char_length(food_name) >= 2),
  category donation_category NOT NULL,
  quantity_kg NUMERIC(8,2) NOT NULL CHECK (quantity_kg > 0 AND quantity_kg <= 5000),
  quantity_label TEXT NOT NULL,
  servings INTEGER NOT NULL CHECK (servings > 0 AND servings <= 10000),
  prepared_at TIMESTAMPTZ NOT NULL,
  best_before TIMESTAMPTZ NOT NULL,
  pickup_address TEXT NOT NULL,
  city TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  description TEXT NOT NULL DEFAULT '',
  dietary_tags TEXT[] NOT NULL DEFAULT '{}',
  allergens TEXT[] NOT NULL DEFAULT '{}',
  hygiene_confirmed BOOLEAN NOT NULL DEFAULT false,
  storage_condition TEXT NOT NULL DEFAULT 'hot_box' CHECK (storage_condition IN ('hot_box', 'refrigerated', 'room_temp_sealed')),
  photo_url TEXT NOT NULL,
  status donation_status NOT NULL DEFAULT 'pending_verification',
  safety_flagged BOOLEAN NOT NULL DEFAULT false,
  safety_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT best_before_after_prepared CHECK (best_before > prepared_at)
);

-- Donation Status History (immutable audit trail of lifecycle)
CREATE TABLE public.donation_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  from_status donation_status,
  to_status donation_status NOT NULL,
  changed_by UUID REFERENCES public.profiles(id),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Food Requests (prevents duplicate requests per user per donation)
CREATE TABLE public.food_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  requester_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  servings_requested INTEGER NOT NULL CHECK (servings_requested > 0),
  pickup_notes TEXT NOT NULL DEFAULT '',
  status request_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_request_per_user_donation UNIQUE (donation_id, requester_id)
);

-- Volunteer Tasks
CREATE TABLE public.volunteer_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donation_id UUID NOT NULL UNIQUE REFERENCES public.donations(id) ON DELETE CASCADE,
  request_id UUID REFERENCES public.food_requests(id) ON DELETE SET NULL,
  volunteer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  pickup_address TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  pickup_lat DOUBLE PRECISION,
  pickup_lng DOUBLE PRECISION,
  delivery_lat DOUBLE PRECISION,
  delivery_lng DOUBLE PRECISION,
  distance_km NUMERIC(6,2) NOT NULL DEFAULT 3.5,
  status volunteer_task_status NOT NULL DEFAULT 'open',
  reward_points INTEGER NOT NULL DEFAULT 50,
  picked_up_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Deliveries (confirmation record)
CREATE TABLE public.deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL UNIQUE REFERENCES public.volunteer_tasks(id) ON DELETE CASCADE,
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  volunteer_id UUID NOT NULL REFERENCES public.profiles(id),
  recipient_id UUID REFERENCES public.profiles(id),
  confirmation_note TEXT,
  proof_photo_url TEXT,
  delivered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Notifications (Realtime enabled)
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'system',
  is_read BOOLEAN NOT NULL DEFAULT false,
  link TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Rewards Ledger (Tamper-resistant, unique source prevents duplicate points)
CREATE TABLE public.rewards_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  points INTEGER NOT NULL CHECK (points > 0),
  reason TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('donation_delivered', 'volunteer_delivery', 'milestone_bonus')),
  source_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_reward_per_source UNIQUE (user_id, source_type, source_id)
);

-- Badges & User Badges
CREATE TABLE public.badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT NOT NULL,
  points_required INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE public.user_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  badge_id UUID NOT NULL REFERENCES public.badges(id) ON DELETE CASCADE,
  awarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, badge_id)
);

-- Donation Certificates
CREATE TABLE public.certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_number TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  donation_id UUID NOT NULL UNIQUE REFERENCES public.donations(id) ON DELETE CASCADE,
  servings INTEGER NOT NULL,
  quantity_kg NUMERIC(8,2) NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Complaints & Safety Reports
CREATE TABLE public.complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('donation', 'user', 'delivery')),
  target_id UUID NOT NULL,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'dismissed')),
  admin_notes TEXT,
  resolved_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Reviews & Testimonials
CREATE TABLE public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL,
  city TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Audit Logs (Admin & Critical State Changes)
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. INDEXES
-- ============================================================================
CREATE INDEX idx_donations_status ON public.donations(status);
CREATE INDEX idx_donations_city ON public.donations(city);
CREATE INDEX idx_donations_category ON public.donations(category);
CREATE INDEX idx_donations_donor ON public.donations(donor_id);
CREATE INDEX idx_donations_best_before ON public.donations(best_before);
CREATE INDEX idx_requests_donation ON public.food_requests(donation_id);
CREATE INDEX idx_requests_requester ON public.food_requests(requester_id);
CREATE INDEX idx_tasks_volunteer ON public.volunteer_tasks(volunteer_id);
CREATE INDEX idx_tasks_status ON public.volunteer_tasks(status);
CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id, is_read);
CREATE INDEX idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- ============================================================================
-- 4. SECURITY HELPER FUNCTIONS & TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_suspended = false
  );
$$;

-- Prevent privilege escalation to admin on public insert or self-update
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
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NOT public.is_admin() THEN
      IF NEW.role <> OLD.role THEN
        RAISE EXCEPTION 'Only administrators can change account roles.';
      END IF;
      IF NEW.is_suspended <> OLD.is_suspended OR NEW.is_verified <> OLD.is_verified THEN
        RAISE EXCEPTION 'Only administrators can change verification or suspension status.';
      END IF;
      IF NEW.reward_points <> OLD.reward_points THEN
        RAISE EXCEPTION 'Reward points can only be updated by verified system actions.';
      END IF;
    END IF;
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_profile_role
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_role();

-- Auto-create profile when a user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested_role TEXT;
  safe_role user_role;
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

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Enforce valid donation status transitions & log status history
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

  -- Terminal states cannot transition further
  IF OLD.status IN ('delivered', 'expired', 'rejected', 'cancelled') THEN
    RAISE EXCEPTION 'Cannot transition donation from terminal status %', OLD.status;
  END IF;

  -- State machine rules
  IF OLD.status = 'draft' AND NEW.status IN ('pending_verification', 'available', 'cancelled') THEN allowed := true;
  ELSIF OLD.status = 'pending_verification' AND NEW.status IN ('available', 'rejected', 'cancelled') THEN allowed := true;
  ELSIF OLD.status = 'available' AND NEW.status IN ('requested', 'expired', 'rejected', 'cancelled') THEN allowed := true;
  ELSIF OLD.status = 'requested' AND NEW.status IN ('accepted', 'available', 'rejected', 'cancelled', 'expired') THEN allowed := true;
  ELSIF OLD.status = 'accepted' AND NEW.status IN ('picked_up', 'cancelled', 'expired') THEN allowed := true;
  ELSIF OLD.status = 'picked_up' AND NEW.status IN ('delivered', 'cancelled') THEN allowed := true;
  END IF;

  IF NOT allowed THEN
    RAISE EXCEPTION 'Invalid donation status transition from % to %', OLD.status, NEW.status;
  END IF;

  -- Prevent expired food from becoming available or delivered
  IF NEW.best_before <= NOW() AND NEW.status IN ('available', 'requested', 'accepted', 'picked_up', 'delivered') THEN
    RAISE EXCEPTION 'Expired food cannot be distributed.';
  END IF;

  NEW.updated_at := NOW();

  INSERT INTO public.donation_status_history (donation_id, from_status, to_status, changed_by)
  VALUES (NEW.id, OLD.status, NEW.status, auth.uid());

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_donation_status
  BEFORE UPDATE ON public.donations
  FOR EACH ROW EXECUTE FUNCTION public.validate_donation_status_transition();

-- Award verified points & issue certificate when donation reaches 'delivered'
CREATE OR REPLACE FUNCTION public.handle_donation_delivered()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  donor_pts INTEGER;
  cert_num TEXT;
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
    ON CONFLICT (user_id, source_type, source_id) DO NOTHING;

    UPDATE public.profiles
    SET reward_points = reward_points + donor_pts
    WHERE id = NEW.donor_id;

    cert_num := 'FL-' || to_char(NOW(), 'YYYYMMDD') || '-' || upper(substring(NEW.id::text, 1, 6));
    INSERT INTO public.certificates (certificate_number, user_id, donation_id, servings, quantity_kg)
    VALUES (cert_num, NEW.donor_id, NEW.id, NEW.servings, NEW.quantity_kg)
    ON CONFLICT (donation_id) DO NOTHING;

    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (
      NEW.donor_id,
      'Donation Delivered & Certificate Issued',
      'Your donation "' || NEW.food_name || '" (' || NEW.servings || ' servings) was delivered. You earned +' || donor_pts || ' points!',
      'delivered',
      '/dashboard'
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_donation_delivered
  AFTER UPDATE ON public.donations
  FOR EACH ROW EXECUTE FUNCTION public.handle_donation_delivered();

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rewards_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "Public can view non-sensitive profile summary" ON public.profiles
  FOR SELECT USING (true);
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id OR public.is_admin());

-- Organisations
CREATE POLICY "Anyone can view verified organisations" ON public.organisations
  FOR SELECT USING (verified_status = 'verified' OR owner_id = auth.uid() OR public.is_admin());
CREATE POLICY "Org owners can create organisation" ON public.organisations
  FOR INSERT WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "Admins or owners can update organisation" ON public.organisations
  FOR UPDATE USING (auth.uid() = owner_id OR public.is_admin());

-- Donations
CREATE POLICY "Available and active donations are viewable" ON public.donations
  FOR SELECT USING (
    status IN ('available', 'requested', 'accepted', 'picked_up', 'delivered')
    OR donor_id = auth.uid()
    OR public.is_admin()
  );
CREATE POLICY "Donors can create donations" ON public.donations
  FOR INSERT WITH CHECK (
    auth.uid() = donor_id
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_suspended = false
        AND p.role IN ('restaurant', 'hotel', 'individual_donor', 'ngo')
    )
  );
CREATE POLICY "Donors or admins can update donations" ON public.donations
  FOR UPDATE USING (donor_id = auth.uid() OR public.is_admin());

-- Status history
CREATE POLICY "Status history readable by stakeholders" ON public.donation_status_history
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.donations d WHERE d.id = donation_id AND d.donor_id = auth.uid())
  );

-- Food Requests
CREATE POLICY "Requesters, donors, and admins can view requests" ON public.food_requests
  FOR SELECT USING (
    requester_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.donations d WHERE d.id = donation_id AND d.donor_id = auth.uid())
  );
CREATE POLICY "Recipients and NGOs can request available food" ON public.food_requests
  FOR INSERT WITH CHECK (
    auth.uid() = requester_id
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_suspended = false AND p.role IN ('ngo', 'recipient')
    )
    AND EXISTS (
      SELECT 1 FROM public.donations d
      WHERE d.id = donation_id AND d.status = 'available' AND d.best_before > NOW() AND d.donor_id <> auth.uid()
    )
  );
CREATE POLICY "Donors, requesters, or admins can update requests" ON public.food_requests
  FOR UPDATE USING (
    requester_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.donations d WHERE d.id = donation_id AND d.donor_id = auth.uid())
  );

-- Volunteer Tasks
CREATE POLICY "Volunteers and stakeholders view tasks" ON public.volunteer_tasks
  FOR SELECT USING (
    status = 'open'
    OR volunteer_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.donations d WHERE d.id = donation_id AND d.donor_id = auth.uid())
  );
CREATE POLICY "Volunteers can claim or update assigned tasks" ON public.volunteer_tasks
  FOR UPDATE USING (
    (volunteer_id IS NULL AND status = 'open' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'volunteer' AND p.is_suspended = false))
    OR volunteer_id = auth.uid()
    OR public.is_admin()
  );

-- Deliveries
CREATE POLICY "Deliveries viewable by stakeholders" ON public.deliveries
  FOR SELECT USING (volunteer_id = auth.uid() OR recipient_id = auth.uid() OR public.is_admin());
CREATE POLICY "Volunteers can insert own delivery confirmation" ON public.deliveries
  FOR INSERT WITH CHECK (auth.uid() = volunteer_id);

-- Notifications
CREATE POLICY "Users view and mark own notifications" ON public.notifications
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Users update own notifications" ON public.notifications
  FOR UPDATE USING (user_id = auth.uid());

-- Rewards & Badges (read-only for users; system writes)
CREATE POLICY "Leaderboard and rewards readable" ON public.rewards_ledger
  FOR SELECT USING (true);
CREATE POLICY "Badges readable by all" ON public.badges
  FOR SELECT USING (true);
CREATE POLICY "User badges readable by all" ON public.user_badges
  FOR SELECT USING (true);

-- Certificates
CREATE POLICY "Users view own certificates" ON public.certificates
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

-- Complaints
CREATE POLICY "Reporters and admins view complaints" ON public.complaints
  FOR SELECT USING (reporter_id = auth.uid() OR public.is_admin());
CREATE POLICY "Authenticated users can submit complaints" ON public.complaints
  FOR INSERT WITH CHECK (auth.uid() = reporter_id);
CREATE POLICY "Only admins update complaints" ON public.complaints
  FOR UPDATE USING (public.is_admin());

-- Reviews
CREATE POLICY "Published reviews readable by all" ON public.reviews
  FOR SELECT USING (is_published = true OR public.is_admin());
CREATE POLICY "Users can create reviews" ON public.reviews
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Audit Logs (Admin only)
CREATE POLICY "Only admins read audit logs" ON public.audit_logs
  FOR SELECT USING (public.is_admin());
CREATE POLICY "Only admins insert audit logs" ON public.audit_logs
  FOR INSERT WITH CHECK (public.is_admin());

-- ============================================================================
-- 6. SEED BADGES & REALTIME PUBLICATION
-- ============================================================================
INSERT INTO public.badges (code, name, description, icon, points_required) VALUES
  ('first_smile', 'First Smile', 'Completed your first verified food rescue.', 'HeartHandshake', 25),
  ('annapurna_hero', 'Annapurna Hero', 'Rescued 250+ meals for people in need.', 'Award', 250),
  ('zero_waste_champ', 'Zero Waste Champion', 'Prevented over 100 kg of surplus food waste.', 'Leaf', 500),
  ('city_guardian', 'City Guardian', 'Top volunteer or donor contributor of the month.', 'ShieldCheck', 1000)
ON CONFLICT (code) DO NOTHING;

-- Enable Supabase Realtime on notifications, donations, and volunteer_tasks
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.donations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.volunteer_tasks;

-- ============================================================================
-- 7. STORAGE BUCKETS & POLICIES
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'donation-photos',
  'donation-photos',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
) ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public can view donation photos" ON storage.objects
  FOR SELECT USING (bucket_id = 'donation-photos');

CREATE POLICY "Authenticated users can upload own donation photos" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'donation-photos'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
