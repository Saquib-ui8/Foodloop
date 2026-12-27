import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { isRtlLanguage, SUPPORTED_LANGUAGES, translate } from '../i18n/translations';
import {
  SAMPLE_AUDIT_LOGS,
  SAMPLE_BADGES,
  SAMPLE_CERTIFICATES,
  SAMPLE_COMMUNITY_COMMENTS,
  SAMPLE_COMMUNITY_POSTS,
  SAMPLE_COMPLAINTS,
  SAMPLE_DONATIONS,
  SAMPLE_NOTIFICATIONS,
  SAMPLE_ORGANISATIONS,
  SAMPLE_REQUESTS,
  SAMPLE_REVIEWS,
  SAMPLE_TASKS,
  SAMPLE_USERS,
} from '../data/sampleData';
import type {
  AuditLog,
  Badge,
  Certificate,
  CommunityComment,
  CommunityPost,
  Complaint,
  DeliveryMethod,
  Donation,
  DonationStatus,
  FoodRequest,
  Language,
  NotificationItem,
  Organisation,
  OrganisationVerificationStatus,
  PlatformSettings,
  PlatformStats,
  PublicUserRole,
  Review,
  UserProfile,
  UserRole,
  VolunteerTask,
  VolunteerTaskStatus,
} from '../types';
import { validateFoodSafety } from '../utils/foodSafety';

interface SignUpPayload {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  role: PublicUserRole;
  location: string;
  city: string;
  organisationName?: string;
  fssaiOrRegNo?: string;
  languagePreference: Language;
}

interface CompleteOnboardingPayload {
  role: PublicUserRole;
  fullName: string;
  phone: string;
  city: string;
  location: string;
  languagePreference: Language;
  organisationName?: string;
  fssaiOrRegNo?: string;
}

interface CreateDonationPayload {
  food_name: string;
  category: Donation['category'];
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
  storage_condition: Donation['storage_condition'];
  photoFile?: File | null;
  photoFallbackUrl?: string;
}

interface UpdateDonationPayload {
  food_name: string;
  category: Donation['category'];
  quantity_kg: number;
  quantity_label: string;
  servings: number;
  prepared_at: string;
  best_before: string;
  pickup_address: string;
  city: string;
  description: string;
}

interface AppContextValue {
  isLiveBackend: boolean;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  setThemeMode: (mode: 'light' | 'dark') => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  isRtl: boolean;
  t: (key: string) => string;

  currentUser: UserProfile | null;
  previewRole: PublicUserRole | null;
  setPreviewRole: (role: PublicUserRole | null) => void;
  effectiveRole: UserRole | null;
  myOrganisation: Organisation | null;
  isOrgApproved: boolean;
  authLoading: boolean;

  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (payload: SignUpPayload) => Promise<{ error?: string; message?: string; requiresEmailVerification?: boolean }>;
  signInWithGoogle: () => Promise<{ error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ error?: string; message?: string }>;
  signOut: () => Promise<void>;
  switchDemoUser: (userId: string) => void;
  completeInitialProfile: (payload: CompleteOnboardingPayload) => Promise<{ error?: string }>;
  updateProfile: (updates: Partial<UserProfile>, avatarFile?: File | null) => Promise<{ error?: string }>;

  users: UserProfile[];
  organisations: Organisation[];
  donations: Donation[];
  requests: FoodRequest[];
  tasks: VolunteerTask[];
  notifications: NotificationItem[];
  badges: Badge[];
  certificates: Certificate[];
  complaints: Complaint[];
  reviews: Review[];
  auditLogs: AuditLog[];
  communityPosts: CommunityPost[];
  communityComments: CommunityComment[];
  platformSettings: PlatformSettings;
  stats: PlatformStats;

  createDonation: (payload: CreateDonationPayload) => Promise<{ error?: string; flagged?: boolean }>;
  updateDonation: (donationId: string, payload: UpdateDonationPayload) => Promise<{ error?: string; flagged?: boolean }>;
  deleteDonation: (donationId: string) => Promise<{ error?: string }>;
  requestFood: (
    donationId: string,
    servingsRequested: number,
    notes: string,
    deliveryMethod?: DeliveryMethod,
    deliveryCoords?: { lat: number; lng: number } | null
  ) => Promise<{ error?: string }>;
  cancelFoodRequest: (requestId: string) => Promise<{ error?: string }>;
  updateRequestStatus: (
    requestId: string,
    status: 'accepted' | 'rejected',
    deliveryMethod?: DeliveryMethod
  ) => Promise<{ error?: string }>;
  claimVolunteerTask: (taskId: string) => Promise<{ error?: string }>;
  updateVolunteerTaskStatus: (
    taskId: string,
    status: VolunteerTaskStatus,
    proofFile?: File | null
  ) => Promise<{ error?: string }>;
  completeDirectDelivery: (donationId: string) => Promise<{ error?: string }>;
  confirmRecipientReceipt: (donationId: string) => Promise<{ error?: string }>;
  verifyCertificateByNumber: (certNumber: string) => Promise<{ certificate: Certificate | null; error?: string }>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  submitComplaint: (payload: {
    target_type: Complaint['target_type'];
    target_id: string;
    subject: string;
    description: string;
  }) => Promise<{ error?: string }>;

  // Community
  createCommunityPost: (payload: {
    title: string;
    content: string;
    category: CommunityPost['category'];
    photoFile?: File | null;
  }) => Promise<{ error?: string }>;
  addCommunityComment: (postId: string, content: string) => Promise<{ error?: string }>;
  toggleLikePost: (postId: string) => Promise<void>;
  adminModeratePost: (postId: string, updates: { is_pinned?: boolean; is_hidden?: boolean; delete?: boolean }) => Promise<{ error?: string }>;

  // Super Admin actions
  adminUpdateDonationStatus: (donationId: string, status: DonationStatus, note?: string) => Promise<{ error?: string }>;
  adminVerifyOrganisation: (
    orgId: string,
    status: OrganisationVerificationStatus,
    adminNotes?: string
  ) => Promise<{ error?: string }>;
  adminToggleSuspendUser: (userId: string) => Promise<{ error?: string }>;
  adminAssignUserRole: (userId: string, role: PublicUserRole) => Promise<{ error?: string }>;
  adminResolveComplaint: (complaintId: string, status: Complaint['status'], notes: string) => Promise<{ error?: string }>;
  adminAwardBonusPoints: (userId: string, points: number, reason: string) => Promise<{ error?: string }>;
  adminCreateCertificate: (
    userId: string,
    donationId: string,
    servings: number,
    quantityKg: number,
    roleTemplate?: 'donor' | 'volunteer' | 'ngo'
  ) => Promise<{ error?: string }>;
  adminUpdatePlatformSettings: (settings: PlatformSettings) => Promise<{ error?: string }>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

const isOrgRoleName = (role: UserRole) => role === 'restaurant' || role === 'hotel' || role === 'ngo';
const isSupportedLanguage = (val: string): val is Language =>
  SUPPORTED_LANGUAGES.some((l) => l.code === val);

const VALID_TRANSITIONS: Record<DonationStatus, DonationStatus[]> = {
  draft: ['pending_verification', 'available', 'cancelled'],
  pending_verification: ['available', 'rejected', 'cancelled'],
  available: ['requested', 'pending_verification', 'expired', 'rejected', 'cancelled'],
  requested: ['accepted', 'available', 'rejected', 'cancelled', 'expired'],
  accepted: ['picked_up', 'cancelled', 'expired'],
  picked_up: ['delivered', 'cancelled'],
  delivered: [],
  expired: [],
  rejected: [],
  cancelled: [],
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('foodloop_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('foodloop_lang') || 'en';
    return isSupportedLanguage(saved) ? saved : 'en';
  });

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [previewRole, setPreviewRole] = useState<PublicUserRole | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);

  const [users, setUsers] = useState<UserProfile[]>(isSupabaseConfigured ? [] : SAMPLE_USERS);
  const [organisations, setOrganisations] = useState<Organisation[]>(
    isSupabaseConfigured ? [] : SAMPLE_ORGANISATIONS
  );
  const [donations, setDonations] = useState<Donation[]>(isSupabaseConfigured ? [] : SAMPLE_DONATIONS);
  const [requests, setRequests] = useState<FoodRequest[]>(isSupabaseConfigured ? [] : SAMPLE_REQUESTS);
  const [tasks, setTasks] = useState<VolunteerTask[]>(isSupabaseConfigured ? [] : SAMPLE_TASKS);
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    isSupabaseConfigured ? [] : SAMPLE_NOTIFICATIONS
  );
  const [badges, setBadges] = useState<Badge[]>(SAMPLE_BADGES);
  const [certificates, setCertificates] = useState<Certificate[]>(
    isSupabaseConfigured ? [] : SAMPLE_CERTIFICATES
  );
  const [complaints, setComplaints] = useState<Complaint[]>(
    isSupabaseConfigured ? [] : SAMPLE_COMPLAINTS
  );
  const [reviews, setReviews] = useState<Review[]>(isSupabaseConfigured ? [] : SAMPLE_REVIEWS);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(
    isSupabaseConfigured ? [] : SAMPLE_AUDIT_LOGS
  );
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>(
    isSupabaseConfigured ? [] : SAMPLE_COMMUNITY_POSTS
  );
  const [communityComments, setCommunityComments] = useState<CommunityComment[]>(
    isSupabaseConfigured ? [] : SAMPLE_COMMUNITY_COMMENTS
  );
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>({
    require_restaurant_approval: true,
    require_hotel_approval: true,
    require_ngo_approval: true,
    auto_flag_servings_threshold: 400,
    community_enabled: true,
  });

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('foodloop_theme', theme);
  }, [theme]);

  // Sync RTL & lang attribute on <html>
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isRtlLanguage(language) ? 'rtl' : 'ltr';
    localStorage.setItem('foodloop_lang', language);
  }, [language]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const setThemeMode = useCallback((mode: 'light' | 'dark') => {
    setTheme(mode);
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
  }, []);

  const t = useCallback((key: string) => translate(language, key), [language]);

  const currentUserIdRef = useRef<string | undefined>(undefined);
  const currentUserRoleRef = useRef<UserRole | undefined>(undefined);
  useEffect(() => {
    currentUserIdRef.current = currentUser?.id;
    currentUserRoleRef.current = currentUser?.role;
    if (currentUser?.role !== 'admin') setPreviewRole(null);
  }, [currentUser?.id, currentUser?.role]);

  const fetchLivePlatformData = useCallback(async (userId?: string, userRole?: UserRole) => {
    if (!supabase) return;

    let authorizedDonationFilter: string | null = null;
    if (userId && userRole !== 'admin') {
      const [taskIdsRes, reqIdsRes] = await Promise.all([
        supabase
          .from('volunteer_tasks')
          .select('donation_id')
          .eq('volunteer_id', userId)
          .in('status', ['assigned', 'en_route_pickup', 'picked_up', 'delivered']),
        supabase
          .from('food_requests')
          .select('donation_id')
          .eq('requester_id', userId)
          .in('status', ['accepted', 'completed']),
      ]);
      const authorizedIds = Array.from(
        new Set([
          ...((taskIdsRes.data || []) as { donation_id: string }[]).map((r) => r.donation_id),
          ...((reqIdsRes.data || []) as { donation_id: string }[]).map((r) => r.donation_id),
        ])
      ).filter(Boolean);
      authorizedDonationFilter =
        authorizedIds.length > 0
          ? `donor_id.eq.${userId},id.in.(${authorizedIds.join(',')})`
          : `donor_id.eq.${userId}`;
    }

    const [pubDonRes, donRes, revRes, badgeRes, orgRes, profRes, postRes, cmtRes, settingsRes] = await Promise.all([
      supabase
        .from('public_donations')
        .select('*')
        .order('created_at', { ascending: false }),
      userId
        ? (() => {
            let q = supabase
              .from('donations')
              .select('*, donor:public_profiles!donor_id(full_name, role)')
              .order('created_at', { ascending: false });
            if (authorizedDonationFilter) q = q.or(authorizedDonationFilter);
            return q;
          })()
        : Promise.resolve({ data: null, error: null }),
      supabase.from('reviews').select('*').eq('is_published', true).order('created_at', { ascending: false }),
      supabase.from('badges').select('*').order('points_required', { ascending: true }),
      supabase.from('organisations').select('*').order('created_at', { ascending: false }),
      userRole === 'admin'
        ? supabase.from('profiles').select('*').order('reward_points', { ascending: false })
        : supabase.from('public_profiles').select('*').order('created_at', { ascending: false }),
      supabase
        .from('community_posts')
        .select('*, author:public_profiles!author_id(full_name, role)')
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('community_comments')
        .select('*, author:public_profiles!author_id(full_name)')
        .order('created_at', { ascending: true }),
      supabase.from('platform_settings').select('*').eq('id', 'general').maybeSingle(),
    ]);

    if (pubDonRes.data || donRes.data) {
      const merged = new Map<string, Donation>();
      for (const row of (pubDonRes.data || []) as Record<string, unknown>[]) {
        const id = String(row.id);
        merged.set(id, {
          ...(row as unknown as Donation),
          pickup_address: '',
        });
      }
      for (const row of (donRes.data || []) as Record<string, unknown>[]) {
        const donor = row.donor as { full_name?: string; role?: UserRole } | null;
        const id = String(row.id);
        merged.set(id, {
          ...(row as unknown as Donation),
          donor_name: donor?.full_name,
          donor_role: donor?.role,
        });
      }
      setDonations(
        Array.from(merged.values()).sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
      );
    }
    if (revRes.data) setReviews(revRes.data as Review[]);
    if (badgeRes.data && badgeRes.data.length > 0) setBadges(badgeRes.data as Badge[]);
    if (orgRes.data) setOrganisations(orgRes.data as Organisation[]);
    if (profRes.data) setUsers(profRes.data as UserProfile[]);
    if (postRes.data) {
      setCommunityPosts(
        postRes.data.map((row: Record<string, unknown>) => {
          const author = row.author as { full_name?: string; role?: UserRole } | null;
          return {
            ...(row as unknown as CommunityPost),
            author_name: author?.full_name ?? 'FoodLoop Member',
            author_role: author?.role,
          };
        })
      );
    }
    if (cmtRes.data) {
      setCommunityComments(
        cmtRes.data.map((row: Record<string, unknown>) => {
          const author = row.author as { full_name?: string } | null;
          return {
            ...(row as unknown as CommunityComment),
            author_name: author?.full_name ?? 'FoodLoop Member',
          };
        })
      );
    }
    if (settingsRes.data?.setting_value) {
      const sv = settingsRes.data.setting_value as Record<string, unknown>;
      const legacyOrgReq = sv.require_org_approval !== undefined ? Boolean(sv.require_org_approval) : true;
      setPlatformSettings({
        require_restaurant_approval: sv.require_restaurant_approval !== undefined ? Boolean(sv.require_restaurant_approval) : legacyOrgReq,
        require_hotel_approval: sv.require_hotel_approval !== undefined ? Boolean(sv.require_hotel_approval) : legacyOrgReq,
        require_ngo_approval: sv.require_ngo_approval !== undefined ? Boolean(sv.require_ngo_approval) : legacyOrgReq,
        community_enabled: sv.community_enabled !== undefined ? Boolean(sv.community_enabled) : true,
        auto_flag_servings_threshold: Number(sv.auto_flag_servings_threshold) || 400,
        updated_at: settingsRes.data.updated_at as string | undefined,
      });
    }

    if (userId) {
      let certQuery = supabase
        .from('certificates')
        .select('*, owner:public_profiles!user_id(full_name), donation:donations!donation_id(food_name)')
        .order('issued_at', { ascending: false });
      if (userRole !== 'admin') {
        certQuery = certQuery.eq('user_id', userId);
      }

      const [reqRes, taskRes, notifRes, certRes, compRes, audRes] = await Promise.all([
        supabase
          .from('food_requests')
          .select('*, donation:donations!donation_id(food_name), requester:public_profiles!requester_id(full_name, role)')
          .order('created_at', { ascending: false }),
        supabase
          .from('volunteer_tasks')
          .select('*, donation:donations!donation_id(food_name, servings), volunteer:public_profiles!volunteer_id(full_name)')
          .order('created_at', { ascending: false }),
        supabase.from('notifications').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
        certQuery,
        supabase
          .from('complaints')
          .select('*, reporter:public_profiles!reporter_id(full_name)')
          .order('created_at', { ascending: false }),
        supabase
          .from('audit_logs')
          .select('*, actor:public_profiles!actor_id(full_name)')
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      if (reqRes.data) {
        setRequests(
          reqRes.data.map((row: Record<string, unknown>) => {
            const don = row.donation as { food_name?: string } | null;
            const req = row.requester as { full_name?: string; role?: UserRole } | null;
            return {
              ...(row as unknown as FoodRequest),
              donation_food_name: don?.food_name,
              requester_name: req?.full_name,
              requester_role: req?.role,
            };
          })
        );
      }
      if (taskRes.data) {
        setTasks(
          taskRes.data.map((row: Record<string, unknown>) => {
            const don = row.donation as { food_name?: string; servings?: number } | null;
            const vol = row.volunteer as { full_name?: string } | null;
            return {
              ...(row as unknown as VolunteerTask),
              food_name: don?.food_name ?? 'Food Rescue Task',
              servings: don?.servings ?? 0,
              volunteer_name: vol?.full_name,
            };
          })
        );
      }
      if (notifRes.data) setNotifications(notifRes.data as NotificationItem[]);
      if (certRes.data) {
        setCertificates(
          certRes.data.map((row: Record<string, unknown>) => {
            const owner = row.owner as { full_name?: string } | null;
            const don = row.donation as { food_name?: string } | null;
            return {
              ...(row as unknown as Certificate),
              recipient_name: owner?.full_name ?? 'FoodLoop Donor',
              food_name: don?.food_name ?? 'Surplus Food Donation',
            };
          })
        );
      }
      if (compRes.data) {
        setComplaints(
          compRes.data.map((row: Record<string, unknown>) => {
            const rep = row.reporter as { full_name?: string } | null;
            return {
              ...(row as unknown as Complaint),
              reporter_name: rep?.full_name,
            };
          })
        );
      }
      if (audRes.data) {
        setAuditLogs(
          audRes.data.map((row: Record<string, unknown>) => {
            const actor = row.actor as { full_name?: string } | null;
            return {
              ...(row as unknown as AuditLog),
              actor_name: actor?.full_name,
            };
          })
        );
      }
    }
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;
    const applyLoadedProfile = async (sessionUser: { id: string; email_confirmed_at?: string | null }) => {
      const { data: profile } = await client
        .from('profiles')
        .select('*')
        .eq('id', sessionUser.id)
        .single();
      if (mounted && profile) {
        const p = profile as UserProfile;
        setCurrentUser({
          ...p,
          email_verified: Boolean(sessionUser.email_confirmed_at),
        });
        if (p.theme_preference === 'dark' || p.theme_preference === 'light') {
          setTheme(p.theme_preference);
        }
        if (p.language_preference && isSupportedLanguage(p.language_preference)) {
          setLanguageState(p.language_preference);
        }
        await fetchLivePlatformData(sessionUser.id, p.role);
      }
    };

    const initAuth = async () => {
      const { data } = await client.auth.getSession();
      if (data.session?.user) {
        await applyLoadedProfile(data.session.user);
      } else {
        await fetchLivePlatformData();
      }
      if (mounted) setAuthLoading(false);
    };

    initAuth();

    const { data: authListener } = client.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        await applyLoadedProfile(session.user);
      } else {
        setCurrentUser(null);
        await fetchLivePlatformData();
      }
    });

    const channel = client
      .channel('foodloop-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'donations' }, () => {
        fetchLivePlatformData(currentUserIdRef.current, currentUserRoleRef.current);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'volunteer_tasks' }, () => {
        fetchLivePlatformData(currentUserIdRef.current, currentUserRoleRef.current);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'organisations' }, () => {
        fetchLivePlatformData(currentUserIdRef.current, currentUserRoleRef.current);
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload) => {
        const n = payload.new as NotificationItem;
        if (currentUserIdRef.current && n.user_id === currentUserIdRef.current) {
          setNotifications((prev) => [n, ...prev]);
        }
      })
      .subscribe();

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
      client.removeChannel(channel);
    };
  }, [fetchLivePlatformData]);

  const pushLocalNotification = useCallback(
    (
      userId: string,
      title: string,
      message: string,
      type: NotificationItem['type'],
      link?: string
    ) => {
      const item: NotificationItem = {
        id: `not-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        user_id: userId,
        title,
        message,
        type,
        is_read: false,
        link,
        created_at: new Date().toISOString(),
      };
      setNotifications((prev) => [item, ...prev]);
    },
    []
  );

  const sendLiveNotification = useCallback(
    async (
      userId: string,
      title: string,
      message: string,
      type: NotificationItem['type'],
      link?: string
    ) => {
      if (supabase) {
        await supabase.from('notifications').insert({ user_id: userId, title, message, type, link });
      } else {
        pushLocalNotification(userId, title, message, type, link);
      }
    },
    [pushLocalNotification]
  );

  const myOrganisation = useMemo(
    () => (currentUser ? organisations.find((o) => o.owner_id === currentUser.id) ?? null : null),
    [currentUser, organisations]
  );

  const effectiveRole: UserRole | null = useMemo(() => {
    if (!currentUser) return null;
    if (currentUser.role === 'admin' && previewRole) return previewRole;
    return currentUser.role;
  }, [currentUser, previewRole]);

  const isOrgApproved = useMemo(() => {
    if (!currentUser) return false;
    if (currentUser.role === 'admin') return true;
    if (!isOrgRoleName(currentUser.role)) return true;
    if (currentUser.role === 'restaurant' && !platformSettings.require_restaurant_approval) return true;
    if (currentUser.role === 'hotel' && !platformSettings.require_hotel_approval) return true;
    if (currentUser.role === 'ngo' && !platformSettings.require_ngo_approval) return true;
    return myOrganisation?.verified_status === 'verified';
  }, [currentUser, myOrganisation, platformSettings]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (supabase) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) return { error: error.message };
        return {};
      }
      const match = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
      if (!match) return { error: 'In Demo Mode, choose a demo persona or register a session account.' };
      if (match.is_suspended) return { error: 'This account is suspended. Contact FoodLoop support.' };
      setCurrentUser(match);
      return {};
    },
    [users]
  );

  const signUp = useCallback(
    async (payload: SignUpPayload) => {
      const safeRole: PublicUserRole = payload.role;
      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email: payload.email,
          password: payload.password,
          options: {
            emailRedirectTo: window.location.origin + '/login',
            data: {
              full_name: payload.fullName,
              phone: payload.phone,
              role: safeRole,
              location: payload.location,
              city: payload.city,
              language_preference: payload.languagePreference,
              organisation_name: isOrgRoleName(safeRole) ? payload.organisationName || payload.fullName : null,
              fssai_or_reg_no: isOrgRoleName(safeRole) ? payload.fssaiOrRegNo || null : null,
            },
          },
        });
        if (error) return { error: error.message };
        return {
          requiresEmailVerification: !data.session,
          message: data.session
            ? 'Account created and signed in!'
            : 'Account created! Please verify your email via the link sent to your inbox before signing in.',
        };
      }

      if (users.some((u) => u.email.toLowerCase() === payload.email.toLowerCase())) {
        return { error: 'An account with this email already exists in this demo session.' };
      }
      const newUser: UserProfile = {
        id: `demo-${Date.now()}`,
        full_name: payload.fullName,
        email: payload.email,
        phone: payload.phone,
        role: safeRole,
        location: payload.location,
        city: payload.city,
        state: 'India',
        language_preference: payload.languagePreference,
        onboarding_completed: true,
        is_verified: !isOrgRoleName(safeRole),
        is_suspended: false,
        email_verified: false,
        reward_points: 0,
        created_at: new Date().toISOString(),
      };
      setUsers((prev) => [newUser, ...prev]);
      if (isOrgRoleName(safeRole)) {
        setOrganisations((prev) => [
          {
            id: `org-${Date.now()}`,
            owner_id: newUser.id,
            name: payload.organisationName || payload.fullName,
            type: safeRole as 'restaurant' | 'hotel' | 'ngo',
            fssai_number: safeRole !== 'ngo' ? payload.fssaiOrRegNo : undefined,
            registration_number: safeRole === 'ngo' ? payload.fssaiOrRegNo : undefined,
            address: payload.location,
            city: payload.city,
            verified_status: 'pending',
            created_at: new Date().toISOString(),
          },
          ...prev,
        ]);
      }
      setCurrentUser(newUser);
      setLanguage(payload.languagePreference);
      return { message: 'Demo session account created.' };
    },
    [setLanguage, users]
  );

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) {
      return { error: 'Google OAuth requires Supabase credentials in .env.' };
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/dashboard' },
    });
    if (error) return { error: error.message };
    return {};
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    if (!supabase) {
      return { message: 'Demo Mode: Password reset emails are sent automatically with Supabase Auth.' };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + '/login',
    });
    if (error) return { error: error.message };
    return { message: 'Password reset link sent to your email.' };
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    setPreviewRole(null);
    setCurrentUser(null);
  }, []);

  const switchDemoUser = useCallback(
    (userId: string) => {
      if (isSupabaseConfigured) return;
      const found = users.find((u) => u.id === userId) ?? null;
      setPreviewRole(null);
      setCurrentUser(found);
      if (found) setLanguage(found.language_preference);
    },
    [setLanguage, users]
  );

  const completeInitialProfile = useCallback(
    async (payload: CompleteOnboardingPayload) => {
      if (!currentUser) return { error: 'Not authenticated.' };
      if (currentUser.role === 'admin') return { error: 'Admin role is preserved.' };

      if (supabase) {
        const { data, error } = await supabase.rpc('complete_initial_profile', {
          p_role: payload.role,
          p_full_name: payload.fullName,
          p_phone: payload.phone,
          p_city: payload.city,
          p_location: payload.location,
          p_language: payload.languagePreference,
          p_org_name: isOrgRoleName(payload.role) ? payload.organisationName || payload.fullName : null,
          p_reg_no: isOrgRoleName(payload.role) ? payload.fssaiOrRegNo || null : null,
        });
        if (error) return { error: error.message };
        if (data) {
          setCurrentUser({ ...(data as UserProfile), email_verified: currentUser.email_verified });
        }
        setLanguage(payload.languagePreference);
        await fetchLivePlatformData(currentUser.id, payload.role);
        return {};
      }

      const updated: UserProfile = {
        ...currentUser,
        full_name: payload.fullName,
        phone: payload.phone,
        city: payload.city,
        location: payload.location,
        language_preference: payload.languagePreference,
        role: payload.role,
        onboarding_completed: true,
      };
      setCurrentUser(updated);
      setUsers((prev) => prev.map((u) => (u.id === currentUser.id ? updated : u)));
      setLanguage(payload.languagePreference);
      return {};
    },
    [currentUser, fetchLivePlatformData, setLanguage]
  );

  const updateProfile = useCallback(
    async (updates: Partial<UserProfile>, avatarFile?: File | null) => {
      if (!currentUser) return { error: 'Not authenticated' };
      const { role: _r, reward_points: _p, is_suspended: _s, is_verified: _v, ...safeUpdates } = updates;

      if (supabase && avatarFile) {
        const ext = avatarFile.name.split('.').pop() || 'jpg';
        const filePath = `${currentUser.id}/avatar-${Date.now()}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from('donation-photos')
          .upload(filePath, avatarFile, { upsert: true });
        if (uploadErr) return { error: `Avatar upload failed: ${uploadErr.message}` };
        const { data: pub } = supabase.storage.from('donation-photos').getPublicUrl(filePath);
        safeUpdates.avatar_url = pub.publicUrl;
      } else if (!supabase && avatarFile) {
        safeUpdates.avatar_url = URL.createObjectURL(avatarFile);
      }

      if (supabase) {
        const { error } = await supabase.from('profiles').update(safeUpdates).eq('id', currentUser.id);
        if (error) return { error: error.message };
      }
      setCurrentUser((prev) => (prev ? { ...prev, ...safeUpdates } : prev));
      setUsers((prev) => prev.map((u) => (u.id === currentUser.id ? { ...u, ...safeUpdates } : u)));
      return {};
    },
    [currentUser]
  );

  const createDonation = useCallback(
    async (payload: CreateDonationPayload) => {
      if (!currentUser) return { error: 'Please sign in to donate food.' };
      if (!['restaurant', 'hotel', 'individual_donor', 'ngo', 'admin'].includes(currentUser.role)) {
        return { error: 'Only Restaurants, Hotels, Individual Donors, NGOs, or Super Admin can donate food.' };
      }
      if (!isOrgApproved) {
        return { error: t('org.pendingBanner') };
      }
      if (currentUser.is_suspended) return { error: 'Account suspended.' };

      const safety = validateFoodSafety({
        category: payload.category,
        preparedAt: payload.prepared_at,
        bestBefore: payload.best_before,
        servings: payload.servings,
        quantityKg: payload.quantity_kg,
        hygieneConfirmed: payload.hygiene_confirmed,
        storageCondition: payload.storage_condition,
        bulkServingsThreshold: platformSettings.auto_flag_servings_threshold,
      });
      if (!safety.passed) return { error: safety.reasons.join(' ') };

      const initialStatus: DonationStatus = safety.requiresAdminReview ? 'pending_verification' : 'available';
      let photoUrl = payload.photoFallbackUrl || '/images/hero-indian-feast.jpg';

      if (supabase && payload.photoFile) {
        const ext = payload.photoFile.name.split('.').pop() || 'jpg';
        const filePath = `${currentUser.id}/${Date.now()}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from('donation-photos')
          .upload(filePath, payload.photoFile, { upsert: false });
        if (uploadErr) return { error: `Photo upload failed: ${uploadErr.message}` };
        const { data: pubUrl } = supabase.storage.from('donation-photos').getPublicUrl(filePath);
        photoUrl = pubUrl.publicUrl;
      }

      if (supabase) {
        const { data, error } = await supabase
          .from('donations')
          .insert({
            donor_id: currentUser.id,
            food_name: payload.food_name,
            category: payload.category,
            quantity_kg: payload.quantity_kg,
            quantity_label: payload.quantity_label,
            servings: payload.servings,
            prepared_at: payload.prepared_at,
            best_before: payload.best_before,
            pickup_address: payload.pickup_address,
            city: payload.city,
            latitude: payload.latitude ?? null,
            longitude: payload.longitude ?? null,
            description: payload.description,
            dietary_tags: payload.dietary_tags,
            allergens: payload.allergens,
            hygiene_confirmed: payload.hygiene_confirmed,
            storage_condition: payload.storage_condition,
            photo_url: photoUrl,
            status: initialStatus,
            safety_flagged: safety.requiresAdminReview,
            safety_notes: safety.reasons.join(' ') || null,
          })
          .select()
          .single();
        if (error) return { error: error.message };
        if (data) {
          setDonations((prev) => [
            { ...(data as Donation), donor_name: currentUser.full_name, donor_role: currentUser.role },
            ...prev,
          ]);
        }
        return { flagged: safety.requiresAdminReview };
      }

      const newDonation: Donation = {
        id: `don-${Date.now()}`,
        donor_id: currentUser.id,
        donor_name: currentUser.full_name,
        donor_role: currentUser.role,
        food_name: payload.food_name,
        category: payload.category,
        quantity_kg: payload.quantity_kg,
        quantity_label: payload.quantity_label,
        servings: payload.servings,
        prepared_at: payload.prepared_at,
        best_before: payload.best_before,
        pickup_address: payload.pickup_address,
        city: payload.city,
        latitude: payload.latitude ?? null,
        longitude: payload.longitude ?? null,
        description: payload.description,
        dietary_tags: payload.dietary_tags,
        allergens: payload.allergens,
        hygiene_confirmed: payload.hygiene_confirmed,
        storage_condition: payload.storage_condition,
        photo_url: photoUrl,
        status: initialStatus,
        safety_flagged: safety.requiresAdminReview,
        safety_notes: safety.reasons.join(' ') || null,
        is_sample: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      setDonations((prev) => [newDonation, ...prev]);
      pushLocalNotification(
        currentUser.id,
        safety.requiresAdminReview ? 'Donation Sent for Safety Review' : 'Donation Live on FoodLoop!',
        safety.requiresAdminReview
          ? `"${payload.food_name}" was flagged for admin review: ${safety.reasons.join(' ')}`
          : `"${payload.food_name}" (${payload.servings} servings) is now visible for rescue.`,
        safety.requiresAdminReview ? 'safety' : 'system',
        '/dashboard'
      );
      return { flagged: safety.requiresAdminReview };
    },
    [currentUser, isOrgApproved, pushLocalNotification, t]
  );

  const updateDonation = useCallback(
    async (donationId: string, payload: UpdateDonationPayload) => {
      if (!currentUser) return { error: 'Please sign in to edit donations.' };
      const existing = donations.find((d) => d.id === donationId);
      if (!existing) return { error: 'Donation not found.' };
      if (existing.donor_id !== currentUser.id && currentUser.role !== 'admin') {
        return { error: 'You can only edit donations you created.' };
      }
      if (['picked_up', 'delivered', 'expired', 'rejected', 'cancelled'].includes(existing.status)) {
        return { error: 'Completed, expired, or cancelled donations cannot be edited.' };
      }

      const safety = validateFoodSafety({
        category: payload.category,
        preparedAt: payload.prepared_at,
        bestBefore: payload.best_before,
        servings: payload.servings,
        quantityKg: payload.quantity_kg,
        hygieneConfirmed: existing.hygiene_confirmed,
        storageCondition: existing.storage_condition,
        bulkServingsThreshold: platformSettings.auto_flag_servings_threshold,
      });
      if (!safety.passed) return { error: safety.reasons.join(' ') };

      const nextStatus: DonationStatus =
        safety.requiresAdminReview && existing.status === 'available'
          ? 'pending_verification'
          : existing.status;

      const updateFields = {
        food_name: payload.food_name.trim(),
        category: payload.category,
        quantity_kg: payload.quantity_kg,
        quantity_label: payload.quantity_label.trim(),
        servings: payload.servings,
        prepared_at: payload.prepared_at,
        best_before: payload.best_before,
        pickup_address: payload.pickup_address.trim(),
        city: payload.city.trim(),
        description: payload.description.trim(),
        status: nextStatus,
        safety_flagged: safety.requiresAdminReview,
        safety_notes: safety.reasons.join(' ') || null,
      };

      if (supabase) {
        let query = supabase.from('donations').update(updateFields).eq('id', donationId);
        if (currentUser.role !== 'admin') query = query.eq('donor_id', currentUser.id);
        const { error } = await query;
        if (error) return { error: error.message };
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return { flagged: safety.requiresAdminReview };
      }

      setDonations((prev) =>
        prev.map((d) => (d.id === donationId ? { ...d, ...updateFields, updated_at: new Date().toISOString() } : d))
      );
      return { flagged: safety.requiresAdminReview };
    },
    [currentUser, donations, fetchLivePlatformData]
  );

  const deleteDonation = useCallback(
    async (donationId: string) => {
      if (!currentUser) return { error: 'Please sign in to delete donations.' };
      const existing = donations.find((d) => d.id === donationId);
      if (!existing) return { error: 'Donation not found.' };
      const isAdmin = currentUser.role === 'admin';

      if (existing.donor_id !== currentUser.id && !isAdmin) {
        return { error: 'You can only delete donations you created.' };
      }

      if (!isAdmin) {
        if (['accepted', 'picked_up', 'delivered'].includes(existing.status)) {
          return { error: 'Cannot delete a donation that is already accepted, in delivery, or delivered.' };
        }
        const hasActiveTask = tasks.some(
          (tk) =>
            tk.donation_id === donationId &&
            ['assigned', 'en_route_pickup', 'picked_up', 'out_for_delivery', 'delivered'].includes(tk.status)
        );
        if (hasActiveTask) {
          return { error: 'Cannot delete a donation with an active or completed volunteer delivery.' };
        }
      }

      if (supabase) {
        if (isAdmin) {
          const { error: rpcErr } = await supabase.rpc('admin_delete_donation', {
            p_donation_id: donationId,
          });
          if (rpcErr) return { error: rpcErr.message };
        } else {
          const { error } = await supabase
            .from('donations')
            .delete()
            .eq('id', donationId)
            .eq('donor_id', currentUser.id);
          if (error) return { error: error.message };
        }
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }

      setDonations((prev) => prev.filter((d) => d.id !== donationId));
      setRequests((prev) => prev.filter((r) => r.donation_id !== donationId));
      setTasks((prev) => prev.filter((tk) => tk.donation_id !== donationId));
      return {};
    },
    [currentUser, donations, fetchLivePlatformData, tasks]
  );

  const requestFood = useCallback(
    async (
      donationId: string,
      servingsRequested: number,
      notes: string,
      deliveryMethod: DeliveryMethod = 'volunteer_delivery',
      deliveryCoords?: { lat: number; lng: number } | null
    ) => {
      if (!currentUser) return { error: 'Please sign in to request food.' };
      if (!['ngo', 'recipient', 'admin'].includes(currentUser.role)) {
        return { error: 'Only NGOs, Food Recipients, or Super Admin can request surplus food.' };
      }
      if (!isOrgApproved) return { error: t('org.pendingBanner') };

      const donation = donations.find((d) => d.id === donationId);
      if (!donation) return { error: 'Donation not found.' };
      if (donation.status !== 'available') return { error: 'This food is no longer available.' };
      if (new Date(donation.best_before).getTime() <= Date.now()) {
        return { error: 'Expired food cannot be requested or distributed.' };
      }
      if (donation.donor_id === currentUser.id) {
        return { error: 'You cannot request your own donation.' };
      }
      if (
        requests.some(
          (r) => r.donation_id === donationId && r.requester_id === currentUser.id && r.status !== 'cancelled'
        )
      ) {
        return { error: 'You have already submitted a request for this donation.' };
      }

      if (supabase) {
        const { error } = await supabase.rpc('submit_food_request', {
          p_donation_id: donationId,
          p_servings: Math.min(servingsRequested, donation.servings),
          p_notes: notes,
          p_delivery_method: deliveryMethod,
          p_delivery_lat: deliveryCoords?.lat ?? null,
          p_delivery_lng: deliveryCoords?.lng ?? null,
        });
        if (error) return { error: error.message };
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }

      const newReq: FoodRequest = {
        id: `req-${Date.now()}`,
        donation_id: donationId,
        donation_food_name: donation.food_name,
        requester_id: currentUser.id,
        requester_name: currentUser.full_name,
        requester_role: currentUser.role,
        servings_requested: Math.min(servingsRequested, donation.servings),
        pickup_notes: notes,
        delivery_method: deliveryMethod,
        status: 'pending',
        created_at: new Date().toISOString(),
      };
      setRequests((prev) => [newReq, ...prev]);
      setDonations((prev) =>
        prev.map((d) =>
          d.id === donationId
            ? { ...d, status: 'requested', delivery_method: deliveryMethod, updated_at: new Date().toISOString() }
            : d
        )
      );
      pushLocalNotification(
        donation.donor_id,
        'New Food Rescue Request',
        `${currentUser.full_name} requested "${donation.food_name}" (${newReq.servings_requested} servings).`,
        'request',
        '/dashboard'
      );
      return {};
    },
    [currentUser, donations, fetchLivePlatformData, isOrgApproved, pushLocalNotification, requests, t]
  );

  const cancelFoodRequest = useCallback(
    async (requestId: string) => {
      if (!currentUser) return { error: 'Please sign in.' };
      const req = requests.find((r) => r.id === requestId);
      if (!req) return { error: 'Request not found.' };
      if (req.requester_id !== currentUser.id && currentUser.role !== 'admin') {
        return { error: 'You can only cancel your own request.' };
      }
      if (req.status !== 'pending') {
        return { error: 'Only pending requests can be cancelled.' };
      }

      if (supabase) {
        const { error } = await supabase.rpc('cancel_food_request', { p_request_id: requestId });
        if (error) return { error: error.message };
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }

      setRequests((prev) => prev.map((r) => (r.id === requestId ? { ...r, status: 'cancelled' } : r)));
      setDonations((prev) =>
        prev.map((d) => (d.id === req.donation_id && d.status === 'requested' ? { ...d, status: 'available' } : d))
      );
      return {};
    },
    [currentUser, fetchLivePlatformData, requests]
  );

  const updateRequestStatus = useCallback(
    async (requestId: string, status: 'accepted' | 'rejected', deliveryMethod?: DeliveryMethod) => {
      const req = requests.find((r) => r.id === requestId);
      if (!req) return { error: 'Request not found.' };
      const donation = donations.find((d) => d.id === req.donation_id);
      if (!donation) return { error: 'Donation not found.' };
      if (req.status !== 'pending') {
        return { error: `This request has already been ${req.status}.` };
      }

      const effectiveMethod: DeliveryMethod = deliveryMethod || req.delivery_method || 'volunteer_delivery';

      if (supabase) {
        const { error } = await supabase.rpc('process_food_request', {
          p_request_id: requestId,
          p_decision: status,
          p_delivery_method: effectiveMethod,
        });
        if (error) return { error: error.message };
        await fetchLivePlatformData(currentUser?.id, currentUser?.role);
        return {};
      }

      const nextDonationStatus: DonationStatus = status === 'accepted' ? 'accepted' : 'available';
      setRequests((prev) =>
        prev.map((r) => {
          if (r.id === requestId) return { ...r, status, delivery_method: effectiveMethod };
          if (status === 'accepted' && r.donation_id === donation.id && r.status === 'pending') {
            return { ...r, status: 'rejected' };
          }
          return r;
        })
      );
      setDonations((prev) =>
        prev.map((d) =>
          d.id === donation.id
            ? { ...d, status: nextDonationStatus, delivery_method: effectiveMethod, updated_at: new Date().toISOString() }
            : d
        )
      );
      if (status === 'accepted' && effectiveMethod === 'volunteer_delivery') {
        const newTask: VolunteerTask = {
          id: `task-${Date.now()}`,
          donation_id: donation.id,
          request_id: req.id,
          volunteer_id: null,
          food_name: donation.food_name,
          servings: donation.servings,
          pickup_address: donation.pickup_address,
          delivery_address: `${req.requester_name ?? 'Recipient'} — ${req.pickup_notes || donation.city}`,
          distance_km: null,
          estimated_minutes_min: null,
          estimated_minutes_max: null,
          status: 'open',
          reward_points: Math.max(35, Math.min(120, donation.servings)),
          created_at: new Date().toISOString(),
        };
        setTasks((prev) => (prev.some((tk) => tk.donation_id === donation.id) ? prev : [newTask, ...prev]));
      }
      pushLocalNotification(
        req.requester_id,
        status === 'accepted' ? 'Food Request Accepted!' : 'Food Request Declined',
        status === 'accepted'
          ? `Your request for "${donation.food_name}" was accepted (${effectiveMethod.replace(/_/g, ' ')}).`
          : `Your request for "${donation.food_name}" was declined.`,
        status === 'accepted' ? 'accepted' : 'system',
        '/dashboard'
      );
      return {};
    },
    [currentUser?.id, currentUser?.role, donations, fetchLivePlatformData, pushLocalNotification, requests]
  );

  const claimVolunteerTask = useCallback(
    async (taskId: string) => {
      if (!currentUser || !['volunteer', 'admin'].includes(currentUser.role)) {
        return { error: 'Only registered Volunteers or Super Admin can accept pickup tasks.' };
      }
      const task = tasks.find((tk) => tk.id === taskId);
      if (!task || task.status !== 'open') return { error: 'Task is no longer available.' };

      if (supabase) {
        const { error } = await supabase.rpc('claim_volunteer_task', { p_task_id: taskId });
        if (error) return { error: error.message };
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }

      setTasks((prev) =>
        prev.map((tk) =>
          tk.id === taskId
            ? {
                ...tk,
                volunteer_id: currentUser.id,
                volunteer_name: currentUser.full_name,
                status: 'assigned',
                estimated_minutes_min: tk.estimated_minutes_min ?? null,
                estimated_minutes_max: tk.estimated_minutes_max ?? null,
                estimated_arrival_at: tk.estimated_arrival_at ?? null,
              }
            : tk
        )
      );
      return {};
    },
    [currentUser, fetchLivePlatformData, tasks]
  );

  const updateVolunteerTaskStatus = useCallback(
    async (taskId: string, status: VolunteerTaskStatus, proofFile?: File | null) => {
      if (!currentUser) return { error: 'Not authenticated' };
      const task = tasks.find((tk) => tk.id === taskId);
      if (!task) return { error: 'Task not found' };

      let proofUrl = task.delivery_proof_url ?? null;
      if (supabase && proofFile) {
        const ext = proofFile.name.split('.').pop() || 'jpg';
        const filePath = `${currentUser.id}/proof-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('donation-photos')
          .upload(filePath, proofFile, { upsert: false });
        if (upErr) return { error: `Proof upload failed: ${upErr.message}` };
        const { data: pub } = supabase.storage.from('donation-photos').getPublicUrl(filePath);
        proofUrl = pub.publicUrl;
      } else if (!supabase && proofFile) {
        proofUrl = URL.createObjectURL(proofFile);
      }

      const nowIso = new Date().toISOString();

      if (supabase) {
        const { error } = await supabase.rpc('advance_volunteer_task', {
          p_task_id: taskId,
          p_next_status: status,
          p_proof_url: proofUrl,
        });
        if (error) return { error: error.message };
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }

      setTasks((prev) =>
        prev.map((tk) =>
          tk.id === taskId
            ? {
                ...tk,
                status,
                delivery_proof_url: proofUrl,
                picked_up_at: status === 'picked_up' ? nowIso : tk.picked_up_at,
                out_for_delivery_at: status === 'out_for_delivery' ? nowIso : tk.out_for_delivery_at,
                delivered_at: status === 'delivered' ? nowIso : tk.delivered_at,
              }
            : tk
        )
      );

      if (status === 'picked_up') {
        setDonations((prev) => prev.map((d) => (d.id === task.donation_id ? { ...d, status: 'picked_up' } : d)));
      } else if (status === 'delivered') {
        const donation = donations.find((d) => d.id === task.donation_id);
        setDonations((prev) => prev.map((d) => (d.id === task.donation_id ? { ...d, status: 'delivered' } : d)));
        if (task.status !== 'delivered') {
          setUsers((prev) =>
            prev.map((u) => {
              if (u.id === currentUser.id) return { ...u, reward_points: u.reward_points + task.reward_points };
              if (donation && u.id === donation.donor_id) {
                return { ...u, reward_points: u.reward_points + Math.max(25, donation.servings * 2) };
              }
              return u;
            })
          );
          setCurrentUser((prev) => (prev ? { ...prev, reward_points: prev.reward_points + task.reward_points } : prev));
          if (donation) {
            const donor = users.find((u) => u.id === donation.donor_id);
            setCertificates((prev) => [
              {
                id: `cert-${Date.now()}`,
                certificate_number: `FL-${nowIso.slice(0, 10).replace(/-/g, '')}-${donation.id.slice(-4).toUpperCase()}`,
                user_id: donation.donor_id,
                recipient_name: donor?.full_name || donation.donor_name || 'FoodLoop Donor',
                recipient_role_template: donor?.role === 'ngo' ? 'ngo' : 'donor',
                donation_id: donation.id,
                food_name: donation.food_name,
                servings: donation.servings,
                quantity_kg: donation.quantity_kg,
                issued_at: nowIso,
              },
              ...prev,
            ]);
          }
          pushLocalNotification(
            currentUser.id,
            'Delivery Confirmed & Rewards Earned!',
            `You delivered "${task.food_name}" and earned +${task.reward_points} points!`,
            'reward',
            '/rewards'
          );
        }
      }
      return {};
    },
    [currentUser, donations, fetchLivePlatformData, pushLocalNotification, tasks, users]
  );

  const completeDirectDelivery = useCallback(
    async (donationId: string) => {
      if (!currentUser) return { error: 'Not authenticated.' };
      if (supabase) {
        const { error } = await supabase.rpc('complete_direct_delivery', { p_donation_id: donationId });
        if (error) return { error: error.message };
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }
      setDonations((prev) =>
        prev.map((d) => (d.id === donationId ? { ...d, status: 'delivered', updated_at: new Date().toISOString() } : d))
      );
      setRequests((prev) => prev.map((r) => (r.donation_id === donationId && r.status === 'accepted' ? { ...r, status: 'fulfilled' } : r)));
      return {};
    },
    [currentUser, fetchLivePlatformData]
  );

  const confirmRecipientReceipt = useCallback(
    async (donationId: string) => {
      if (!currentUser) return { error: 'Not authenticated.' };
      if (supabase) {
        const { error } = await supabase.rpc('confirm_recipient_receipt', { p_donation_id: donationId });
        if (error) return { error: error.message };
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }
      setDonations((prev) =>
        prev.map((d) => (d.id === donationId ? { ...d, recipient_confirmed_at: new Date().toISOString() } : d))
      );
      return {};
    },
    [currentUser, fetchLivePlatformData]
  );

  const verifyCertificateByNumber = useCallback(
    async (certNumber: string): Promise<{ certificate: Certificate | null; error?: string }> => {
      if (supabase) {
        const { data, error } = await supabase.rpc('verify_certificate', { p_cert_number: certNumber });
        if (error) return { certificate: null, error: error.message };
        const row = Array.isArray(data) ? data[0] : data;
        if (!row) return { certificate: null, error: 'No verified certificate found with this ID.' };
        return {
          certificate: {
            id: row.certificate_number,
            certificate_number: row.certificate_number,
            user_id: '',
            recipient_name: row.recipient_name,
            recipient_role_template: row.recipient_role_template,
            donation_id: '',
            food_name: row.food_name,
            servings: row.servings,
            quantity_kg: Number(row.quantity_kg),
            issued_at: row.issued_at,
          },
        };
      }
      const found = certificates.find((c) => c.certificate_number.toUpperCase() === certNumber.trim().toUpperCase());
      return found ? { certificate: found } : { certificate: null, error: 'Certificate not found.' };
    },
    [certificates]
  );

  const markNotificationRead = useCallback(async (id: string) => {
    if (supabase) await supabase.from('notifications').update({ is_read: true }).eq('id', id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    if (!currentUser) return;
    if (supabase) await supabase.from('notifications').update({ is_read: true }).eq('user_id', currentUser.id);
    setNotifications((prev) => prev.map((n) => (n.user_id === currentUser.id ? { ...n, is_read: true } : n)));
  }, [currentUser]);

  const submitComplaint = useCallback(
    async (payload: {
      target_type: Complaint['target_type'];
      target_id: string;
      subject: string;
      description: string;
    }) => {
      if (!currentUser) return { error: 'Please sign in to submit a report.' };
      if (supabase) {
        const { error } = await supabase.from('complaints').insert({ reporter_id: currentUser.id, ...payload });
        if (error) return { error: error.message };
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }
      setComplaints((prev) => [
        {
          id: `comp-${Date.now()}`,
          reporter_id: currentUser.id,
          reporter_name: currentUser.full_name,
          ...payload,
          status: 'open',
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      return {};
    },
    [currentUser, fetchLivePlatformData]
  );

  // Community
  const createCommunityPost = useCallback(
    async (payload: {
      title: string;
      content: string;
      category: CommunityPost['category'];
      photoFile?: File | null;
    }) => {
      if (!currentUser) return { error: 'Please sign in to post in FoodLoop Community.' };
      if (payload.category === 'announcement' && currentUser.role !== 'admin') {
        return { error: 'Only Super Admin can publish official announcements.' };
      }

      let photoUrl: string | null = null;
      if (supabase && payload.photoFile) {
        const ext = payload.photoFile.name.split('.').pop() || 'jpg';
        const filePath = `${currentUser.id}/community-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('donation-photos')
          .upload(filePath, payload.photoFile, { upsert: false });
        if (upErr) return { error: `Photo upload failed: ${upErr.message}` };
        const { data: pub } = supabase.storage.from('donation-photos').getPublicUrl(filePath);
        photoUrl = pub.publicUrl;
      } else if (!supabase && payload.photoFile) {
        photoUrl = URL.createObjectURL(payload.photoFile);
      }

      if (supabase) {
        const { error } = await supabase.from('community_posts').insert({
          author_id: currentUser.id,
          title: payload.title.trim(),
          content: payload.content.trim(),
          category: payload.category,
          photo_url: photoUrl,
          is_pinned: payload.category === 'announcement' && currentUser.role === 'admin',
        });
        if (error) return { error: error.message };
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }

      setCommunityPosts((prev) => [
        {
          id: `post-${Date.now()}`,
          author_id: currentUser.id,
          author_name: currentUser.full_name,
          author_role: currentUser.role,
          title: payload.title.trim(),
          content: payload.content.trim(),
          category: payload.category,
          photo_url: photoUrl,
          likes_count: 0,
          is_pinned: payload.category === 'announcement' && currentUser.role === 'admin',
          is_hidden: false,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      return {};
    },
    [currentUser, fetchLivePlatformData]
  );

  const addCommunityComment = useCallback(
    async (postId: string, content: string) => {
      if (!currentUser) return { error: 'Please sign in to comment.' };
      if (!content.trim()) return { error: 'Comment cannot be empty.' };
      if (supabase) {
        const { error } = await supabase.from('community_comments').insert({
          post_id: postId,
          author_id: currentUser.id,
          content: content.trim(),
        });
        if (error) return { error: error.message };
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }
      setCommunityComments((prev) => [
        ...prev,
        {
          id: `cmt-${Date.now()}`,
          post_id: postId,
          author_id: currentUser.id,
          author_name: currentUser.full_name,
          content: content.trim(),
          is_hidden: false,
          created_at: new Date().toISOString(),
        },
      ]);
      return {};
    },
    [currentUser, fetchLivePlatformData]
  );

  const toggleLikePost = useCallback(
    async (postId: string) => {
      const target = communityPosts.find((p) => p.id === postId);
      if (!target) return;
      if (supabase) {
        const { data, error } = await supabase.rpc('toggle_community_like', { p_post_id: postId });
        if (!error && typeof data === 'number') {
          setCommunityPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, likes_count: data } : p)));
        }
        return;
      }
      setCommunityPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, likes_count: p.likes_count + 1 } : p))
      );
    },
    [communityPosts]
  );

  const adminModeratePost = useCallback(
    async (postId: string, updates: { is_pinned?: boolean; is_hidden?: boolean; delete?: boolean }) => {
      if (!currentUser || currentUser.role !== 'admin') return { error: 'Super Admin access required.' };
      if (supabase) {
        if (updates.delete) {
          const { error } = await supabase.from('community_posts').delete().eq('id', postId);
          if (error) return { error: error.message };
        } else {
          const { error } = await supabase.from('community_posts').update(updates).eq('id', postId);
          if (error) return { error: error.message };
        }
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }
      if (updates.delete) {
        setCommunityPosts((prev) => prev.filter((p) => p.id !== postId));
      } else {
        setCommunityPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, ...updates } : p)));
      }
      return {};
    },
    [currentUser, fetchLivePlatformData]
  );

  // Super Admin Operations
  const adminUpdateDonationStatus = useCallback(
    async (donationId: string, status: DonationStatus, note?: string) => {
      if (!currentUser || currentUser.role !== 'admin') return { error: 'Admin access required.' };
      const target = donations.find((d) => d.id === donationId);
      if (!target) return { error: 'Donation not found.' };

      const allowed = VALID_TRANSITIONS[target.status] ?? [];
      if (!allowed.includes(status)) return { error: `Invalid transition from ${target.status} to ${status}.` };

      if (supabase) {
        const { error } = await supabase
          .from('donations')
          .update({ status, safety_notes: note ?? target.safety_notes })
          .eq('id', donationId);
        if (error) return { error: error.message };
        await supabase.from('audit_logs').insert({
          actor_id: currentUser.id,
          action: `DONATION_${status.toUpperCase()}`,
          entity_type: 'donation',
          entity_id: donationId,
          details: { note: note ?? '' },
        });
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }

      setDonations((prev) =>
        prev.map((d) =>
          d.id === donationId
            ? { ...d, status, safety_notes: note ?? d.safety_notes, updated_at: new Date().toISOString() }
            : d
        )
      );
      setAuditLogs((prev) => [
        {
          id: `aud-${Date.now()}`,
          actor_id: currentUser.id,
          actor_name: currentUser.full_name,
          action: `DONATION_${status.toUpperCase()}`,
          entity_type: 'donation',
          entity_id: donationId,
          details: { food_name: target.food_name, note: note ?? '' },
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      return {};
    },
    [currentUser, donations, fetchLivePlatformData]
  );

  const adminVerifyOrganisation = useCallback(
    async (orgId: string, status: OrganisationVerificationStatus, adminNotes?: string) => {
      if (!currentUser || currentUser.role !== 'admin') return { error: 'Admin access required.' };
      const org = organisations.find((o) => o.id === orgId);
      if (!org) return { error: 'Organisation not found.' };
      if (org.verified_status === status && (org.admin_notes || '') === (adminNotes || '')) {
        return { error: `Organisation is already ${status}.` };
      }

      if (supabase) {
        const { error } = await supabase.rpc('admin_verify_organisation', {
          p_org_id: orgId,
          p_status: status,
          p_admin_notes: adminNotes ?? null,
        });
        if (error) return { error: error.message };
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }

      setOrganisations((prev) =>
        prev.map((o) =>
          o.id === orgId
            ? {
                ...o,
                verified_status: status,
                admin_notes: adminNotes ?? null,
                verified_at: status === 'verified' ? new Date().toISOString() : o.verified_at,
              }
            : o
        )
      );
      if (status === 'verified') {
        setUsers((prev) => prev.map((u) => (u.id === org.owner_id ? { ...u, is_verified: true } : u)));
      }
      pushLocalNotification(
        org.owner_id,
        `Organisation Application: ${status.replace('_', ' ').toUpperCase()}`,
        adminNotes || `Your organisation "${org.name}" is now ${status}.`,
        'approval',
        '/dashboard'
      );
      return {};
    },
    [currentUser, fetchLivePlatformData, organisations, pushLocalNotification]
  );

  const adminToggleSuspendUser = useCallback(
    async (userId: string) => {
      if (!currentUser || currentUser.role !== 'admin') return { error: 'Admin access required.' };
      const target = users.find((u) => u.id === userId);
      if (!target) return { error: 'User not found.' };
      if (target.id === currentUser.id) return { error: 'You cannot suspend your own Super Admin account.' };

      const nextSuspended = !target.is_suspended;
      if (supabase) {
        const { error } = await supabase.from('profiles').update({ is_suspended: nextSuspended }).eq('id', userId);
        if (error) return { error: error.message };
        await supabase.from('audit_logs').insert({
          actor_id: currentUser.id,
          action: nextSuspended ? 'USER_SUSPENDED' : 'USER_UNSUSPENDED',
          entity_type: 'user',
          entity_id: userId,
          details: { email: target.email },
        });
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, is_suspended: nextSuspended } : u)));
      return {};
    },
    [currentUser, fetchLivePlatformData, users]
  );

  const adminAssignUserRole = useCallback(
    async (userId: string, role: PublicUserRole) => {
      if (!currentUser || currentUser.role !== 'admin') return { error: 'Super Admin access required.' };
      if (userId === currentUser.id) return { error: 'Use the Role Switcher to preview roles without changing your Super Admin account.' };

      if (supabase) {
        const { error } = await supabase.from('profiles').update({ role }).eq('id', userId);
        if (error) return { error: error.message };
        await supabase.from('audit_logs').insert({
          actor_id: currentUser.id,
          action: 'USER_ROLE_UPDATED',
          entity_type: 'user',
          entity_id: userId,
          details: { role },
        });
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));
      return {};
    },
    [currentUser, fetchLivePlatformData]
  );

  const adminResolveComplaint = useCallback(
    async (complaintId: string, status: Complaint['status'], notes: string) => {
      if (!currentUser || currentUser.role !== 'admin') return { error: 'Admin access required.' };
      const target = complaints.find((c) => c.id === complaintId);
      if (supabase) {
        const { error } = await supabase
          .from('complaints')
          .update({ status, admin_notes: notes, resolved_by: currentUser.id })
          .eq('id', complaintId);
        if (error) return { error: error.message };
        await supabase.from('audit_logs').insert({
          actor_id: currentUser.id,
          action: `COMPLAINT_${status.toUpperCase()}`,
          entity_type: 'complaint',
          entity_id: complaintId,
          details: {
            summary: `Super Admin marked complaint "${target?.subject || complaintId}" as ${status}`,
            notes,
          },
        });
        if (target?.reporter_id) {
          await supabase.from('notifications').insert({
            user_id: target.reporter_id,
            title: `Complaint ${status.charAt(0).toUpperCase() + status.slice(1)}`,
            message: `Your report "${target.subject}" was marked as ${status}.${notes ? ` Note: ${notes}` : ''}`,
            type: 'system',
            link: '/dashboard',
          });
        }
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }
      setComplaints((prev) =>
        prev.map((c) => (c.id === complaintId ? { ...c, status, admin_notes: notes } : c))
      );
      if (target?.reporter_id) {
        pushLocalNotification(
          target.reporter_id,
          `Complaint ${status.charAt(0).toUpperCase() + status.slice(1)}`,
          `Your report "${target.subject}" was marked as ${status}.${notes ? ` Note: ${notes}` : ''}`,
          'system',
          '/dashboard'
        );
      }
      return {};
    },
    [complaints, currentUser, fetchLivePlatformData, pushLocalNotification]
  );

  const adminAwardBonusPoints = useCallback(
    async (userId: string, points: number, reason: string) => {
      if (!currentUser || currentUser.role !== 'admin') return { error: 'Super Admin access required.' };
      if (points <= 0) return { error: 'Points must be positive.' };
      if (supabase) {
        const { error } = await supabase.rpc('admin_award_points', {
          p_user_id: userId,
          p_points: points,
          p_reason: reason,
        });
        if (error) return { error: error.message };
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, reward_points: u.reward_points + points } : u)));
      pushLocalNotification(userId, 'Bonus Points Awarded!', `${reason} (+${points} pts)`, 'reward', '/rewards');
      return {};
    },
    [currentUser, fetchLivePlatformData, pushLocalNotification]
  );

  const adminCreateCertificate = useCallback(
    async (
      userId: string,
      donationId: string,
      servings: number,
      quantityKg: number,
      roleTemplate: 'donor' | 'volunteer' | 'ngo' = 'donor'
    ) => {
      if (!currentUser || currentUser.role !== 'admin') return { error: 'Super Admin access required.' };
      const certNumber = `FL-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random()
        .toString(36)
        .slice(2, 8)
        .toUpperCase()}`;

      if (supabase) {
        const { error } = await supabase.from('certificates').insert({
          certificate_number: certNumber,
          user_id: userId,
          donation_id: donationId,
          servings,
          quantity_kg: quantityKg,
          recipient_role_template: roleTemplate,
        });
        if (error) return { error: error.message };
        await sendLiveNotification(
          userId,
          'Gratitude Certificate Issued!',
          `Super Admin issued your verified ${roleTemplate} certificate (${certNumber}).`,
          'reward',
          '/rewards'
        );
        await fetchLivePlatformData(currentUser.id, currentUser.role);
        return {};
      }
      const u = users.find((x) => x.id === userId);
      const d = donations.find((x) => x.id === donationId);
      setCertificates((prev) => [
        {
          id: `cert-${Date.now()}`,
          certificate_number: certNumber,
          user_id: userId,
          recipient_name: u?.full_name || 'FoodLoop Contributor',
          recipient_role_template: roleTemplate,
          donation_id: donationId,
          food_name: d?.food_name || 'Verified Food Rescue',
          servings,
          quantity_kg: quantityKg,
          issued_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      return {};
    },
    [currentUser, donations, fetchLivePlatformData, sendLiveNotification, users]
  );

  const adminUpdatePlatformSettings = useCallback(
    async (settings: PlatformSettings) => {
      if (!currentUser || currentUser.role !== 'admin') return { error: 'Super Admin access required.' };
      const updatedAt = new Date().toISOString();
      const payloadToSave = {
        require_restaurant_approval: settings.require_restaurant_approval,
        require_hotel_approval: settings.require_hotel_approval,
        require_ngo_approval: settings.require_ngo_approval,
        community_enabled: settings.community_enabled,
        auto_flag_servings_threshold: settings.auto_flag_servings_threshold,
      };
      if (supabase) {
        const { error } = await supabase
          .from('platform_settings')
          .upsert({ id: 'general', setting_value: payloadToSave, updated_by: currentUser.id, updated_at: updatedAt });
        if (error) return { error: error.message };
      }
      setPlatformSettings({ ...payloadToSave, updated_at: updatedAt });
      return {};
    },
    [currentUser]
  );

  const stats = useMemo<PlatformStats>(() => {
    const validDonations = donations.filter((d) => d.status !== 'rejected' && d.status !== 'cancelled');
    return {
      totalDonations: validDonations.length,
      mealsRescued: validDonations.reduce((acc, d) => acc + d.servings, 0),
      kgSaved: Number(validDonations.reduce((acc, d) => acc + Number(d.quantity_kg), 0).toFixed(1)),
      activeNgos: organisations.filter((o) => o.type === 'ngo' && o.verified_status === 'verified').length,
      activeVolunteers: users.filter((u) => u.role === 'volunteer' && !u.is_suspended).length,
      completedDeliveries: tasks.filter((tk) => tk.status === 'delivered').length,
      pendingApprovals: organisations.filter((o) => o.verified_status === 'pending' || o.verified_status === 'info_requested').length,
      isSampleData: !isSupabaseConfigured,
    };
  }, [donations, organisations, tasks, users]);

  const value: AppContextValue = {
    isLiveBackend: isSupabaseConfigured,
    theme,
    toggleTheme,
    setThemeMode,
    language,
    setLanguage,
    isRtl: isRtlLanguage(language),
    t,
    currentUser,
    previewRole,
    setPreviewRole,
    effectiveRole,
    myOrganisation,
    isOrgApproved,
    authLoading,
    signIn,
    signUp,
    signInWithGoogle,
    sendPasswordReset,
    signOut,
    switchDemoUser,
    completeInitialProfile,
    updateProfile,
    users,
    organisations,
    donations,
    requests,
    tasks,
    notifications,
    badges,
    certificates,
    complaints,
    reviews,
    auditLogs,
    communityPosts,
    communityComments,
    platformSettings,
    stats,
    createDonation,
    updateDonation,
    deleteDonation,
    requestFood,
    cancelFoodRequest,
    updateRequestStatus,
    claimVolunteerTask,
    updateVolunteerTaskStatus,
    completeDirectDelivery,
    confirmRecipientReceipt,
    verifyCertificateByNumber,
    markNotificationRead,
    markAllNotificationsRead,
    submitComplaint,
    createCommunityPost,
    addCommunityComment,
    toggleLikePost,
    adminModeratePost,
    adminUpdateDonationStatus,
    adminVerifyOrganisation,
    adminToggleSuspendUser,
    adminAssignUserRole,
    adminResolveComplaint,
    adminAwardBonusPoints,
    adminCreateCertificate,
    adminUpdatePlatformSettings,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
