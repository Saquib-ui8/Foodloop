export type Language =
  | 'en'
  | 'hi'
  | 'mr'
  | 'gu'
  | 'bn'
  | 'ta'
  | 'te'
  | 'kn'
  | 'ml'
  | 'pa'
  | 'ur'
  | 'or'
  | 'as';

export type PublicUserRole =
  | 'restaurant'
  | 'hotel'
  | 'ngo'
  | 'volunteer'
  | 'individual_donor'
  | 'recipient';

export type UserRole = PublicUserRole | 'admin';

export type DonationCategory =
  | 'cooked_meals'
  | 'rice_and_grains'
  | 'fruits'
  | 'vegetables'
  | 'bakery_products'
  | 'packaged_food'
  | 'other';

export type DonationStatus =
  | 'draft'
  | 'pending_verification'
  | 'available'
  | 'requested'
  | 'accepted'
  | 'picked_up'
  | 'delivered'
  | 'expired'
  | 'rejected'
  | 'cancelled';

export type FoodRequestStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'fulfilled';

export type VolunteerTaskStatus =
  | 'open'
  | 'assigned'
  | 'en_route_pickup'
  | 'picked_up'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type DeliveryMethod = 'volunteer_delivery' | 'donor_delivery' | 'self_pickup' | 'ngo_collection';

export type OrganisationVerificationStatus = 'pending' | 'verified' | 'rejected' | 'info_requested';

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  location: string;
  city: string;
  state: string;
  language_preference: Language;
  theme_preference?: 'light' | 'dark';
  notify_email?: boolean;
  notify_realtime?: boolean;
  streak_days?: number;
  last_donation_date?: string | null;
  onboarding_completed?: boolean;
  avatar_url?: string | null;
  is_verified: boolean;
  is_suspended: boolean;
  email_verified: boolean;
  reward_points: number;
  created_at: string;
}

export interface Organisation {
  id: string;
  owner_id: string;
  name: string;
  type: 'restaurant' | 'hotel' | 'ngo';
  registration_number?: string;
  fssai_number?: string;
  address: string;
  city: string;
  verified_status: OrganisationVerificationStatus;
  admin_notes?: string | null;
  verified_at?: string | null;
  created_at: string;
}

export interface FoodSafetyCheck {
  passed: boolean;
  requiresAdminReview: boolean;
  reasons: string[];
  shelfLifeHours: number;
}

export interface Donation {
  id: string;
  donor_id: string;
  donor_name?: string;
  donor_role?: UserRole;
  organisation_name?: string;
  food_name: string;
  category: DonationCategory;
  quantity_kg: number;
  quantity_label: string;
  servings: number;
  prepared_at: string;
  best_before: string;
  pickup_address: string;
  city: string;
  latitude?: number | null;
  longitude?: number | null;
  description: string;
  dietary_tags: string[];
  allergens: string[];
  hygiene_confirmed: boolean;
  storage_condition: 'hot_box' | 'refrigerated' | 'room_temp_sealed';
  photo_url: string;
  status: DonationStatus;
  delivery_method?: DeliveryMethod;
  recipient_confirmed_at?: string | null;
  safety_flagged: boolean;
  safety_notes?: string | null;
  is_sample?: boolean;
  created_at: string;
  updated_at: string;
}

export interface DonationStatusHistory {
  id: string;
  donation_id: string;
  from_status: DonationStatus | null;
  to_status: DonationStatus;
  changed_by: string;
  note?: string;
  created_at: string;
}

export interface FoodRequest {
  id: string;
  donation_id: string;
  donation_food_name?: string;
  requester_id: string;
  requester_name?: string;
  requester_role?: UserRole;
  servings_requested: number;
  pickup_notes: string;
  delivery_method?: DeliveryMethod;
  status: FoodRequestStatus;
  created_at: string;
}

export interface VolunteerTask {
  id: string;
  donation_id: string;
  request_id?: string | null;
  volunteer_id?: string | null;
  volunteer_name?: string;
  food_name: string;
  servings: number;
  pickup_address: string;
  delivery_address: string;
  pickup_lat?: number | null;
  pickup_lng?: number | null;
  delivery_lat?: number | null;
  delivery_lng?: number | null;
  distance_km: number | null;
  status: VolunteerTaskStatus;
  reward_points: number;
  estimated_minutes_min?: number | null;
  estimated_minutes_max?: number | null;
  estimated_arrival_at?: string | null;
  picked_up_at?: string | null;
  out_for_delivery_at?: string | null;
  delivered_at?: string | null;
  delivery_proof_url?: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'request' | 'accepted' | 'pickup' | 'delivered' | 'safety' | 'reward' | 'system' | 'approval' | 'announcement';
  is_read: boolean;
  link?: string;
  created_at: string;
}

export interface Badge {
  id: string;
  code: string;
  name: string;
  description: string;
  icon: string;
  points_required: number;
}

export interface Certificate {
  id: string;
  certificate_number: string;
  user_id: string;
  recipient_name: string;
  recipient_role_template?: 'donor' | 'volunteer' | 'ngo';
  donation_id: string;
  food_name: string;
  servings: number;
  quantity_kg: number;
  issued_at: string;
}

export interface Complaint {
  id: string;
  reporter_id: string;
  reporter_name?: string;
  target_type: 'donation' | 'user' | 'delivery';
  target_id: string;
  subject: string;
  description: string;
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  admin_notes?: string;
  created_at: string;
}

export interface Review {
  id: string;
  author_name: string;
  author_role: string;
  city: string;
  rating: number;
  comment: string;
  is_sample?: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string;
  actor_name?: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface CommunityPost {
  id: string;
  author_id: string;
  author_name?: string;
  author_role?: UserRole;
  title: string;
  content: string;
  category: 'story' | 'achievement' | 'milestone' | 'announcement';
  photo_url?: string | null;
  likes_count: number;
  is_pinned: boolean;
  is_hidden: boolean;
  created_at: string;
}

export interface CommunityComment {
  id: string;
  post_id: string;
  author_id: string;
  author_name?: string;
  content: string;
  is_hidden: boolean;
  created_at: string;
}

export interface PlatformSettings {
  require_restaurant_approval: boolean;
  require_hotel_approval: boolean;
  require_ngo_approval: boolean;
  community_enabled: boolean;
  auto_flag_servings_threshold: number;
  updated_at?: string;
}

export interface PlatformStats {
  totalDonations: number;
  mealsRescued: number;
  kgSaved: number;
  activeNgos: number;
  activeVolunteers: number;
  completedDeliveries: number;
  pendingApprovals: number;
  isSampleData: boolean;
}
