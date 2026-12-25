import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Flag,
  HeartHandshake,
  LayoutDashboard,
  Package,
  Pencil,
  Settings,
  Shield,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';
import { DeliveryTimeline } from '../components/DeliveryTimeline';
import { SUPPORTED_LANGUAGES } from '../i18n/translations';
import { calculateFoodImpact } from '../utils/impactCalculator';
import { downloadDonationCertificate } from '../utils/certificateGenerator';
import type { Complaint, Donation, DonationCategory, Language, PublicUserRole } from '../types';

type Tab = 'overview' | 'activity' | 'certificates' | 'notifications' | 'settings';

const toLocalDatetimeInput = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`;
};

function getRewardLevel(points: number): { name: string; color: string; nextAt: number | null } {
  if (points >= 1000) return { name: 'Platinum', color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50', nextAt: null };
  if (points >= 500) return { name: 'Gold', color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50', nextAt: 1000 };
  if (points >= 250) return { name: 'Silver', color: 'text-[#3D4A40] dark:text-[#C8D1CA] bg-[#FFFCF6] dark:bg-[#1F2421] dark:bg-[#2A312D]', nextAt: 500 };
  return { name: 'Bronze', color: 'text-orange-700 bg-orange-50 dark:bg-orange-950/50', nextAt: 250 };
}

export const DashboardPage: React.FC = () => {
  const {
    t,
    currentUser,
    effectiveRole,
    previewRole,
    setPreviewRole,
    myOrganisation,
    isOrgApproved,
    donations,
    requests,
    tasks,
    notifications,
    certificates,
    badges,
    theme,
    setThemeMode,
    updateRequestStatus,
    cancelFoodRequest,
    updateDonation,
    deleteDonation,
    completeDirectDelivery,
    confirmRecipientReceipt,
    submitComplaint,
    updateProfile,
    markNotificationRead,
    setLanguage,
  } = useApp();

  const [tab, setTab] = useState<Tab>('overview');
  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Edit Donation modal state
  const [editingDonation, setEditingDonation] = useState<Donation | null>(null);
  const [editForm, setEditForm] = useState({
    food_name: '',
    category: 'cooked_meals' as DonationCategory,
    quantity_kg: 10,
    quantity_label: '',
    servings: 20,
    prepared_at: '',
    best_before: '',
    pickup_address: '',
    city: '',
    description: '',
  });
  const [editSaving, setEditSaving] = useState(false);

  // Delete confirmation popup state
  const [deletingDonation, setDeletingDonation] = useState<Donation | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Complaint modal state
  const [complaintTarget, setComplaintTarget] = useState<{ type: Complaint['target_type']; id: string } | null>(null);
  const [complaintSubject, setComplaintSubject] = useState('Delivery delay');
  const [complaintDesc, setComplaintDesc] = useState('');

  // Profile form
  const [profileForm, setProfileForm] = useState({
    full_name: currentUser?.full_name || '',
    phone: currentUser?.phone || '',
    city: currentUser?.city || '',
    location: currentUser?.location || '',
    language_preference: (currentUser?.language_preference || 'en') as Language,
    notify_email: currentUser?.notify_email ?? true,
    notify_realtime: currentUser?.notify_realtime ?? true,
  });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="foodloop-card p-8 space-y-4">
          <h1 className="text-2xl font-extrabold">Sign In Required</h1>
          <p className="text-sm text-[#525E55] dark:text-[#AAB5AD]">Please sign in to access your personalised FoodLoop dashboard.</p>
          <Link to="/login" className="btn-primary inline-flex">{t('nav.login')}</Link>
        </div>
      </div>
    );
  }

  if (currentUser.role !== 'admin' && currentUser.onboarding_completed === false) {
    return <Navigate to="/complete-profile" replace />;
  }

  const activeRole = effectiveRole ?? currentUser.role;
  const isAdminMode = currentUser.role === 'admin' && !previewRole;
  const isDonor = ['restaurant', 'hotel', 'individual_donor'].includes(activeRole) || isAdminMode;
  const isNgo = activeRole === 'ngo';
  const isVolunteer = activeRole === 'volunteer';
  const isRecipient = activeRole === 'recipient';

  const myDonations = donations.filter((d) => d.donor_id === currentUser.id);
  const incomingRequests = requests.filter((r) => myDonations.some((d) => d.id === r.donation_id));
  const myRequests = requests.filter((r) => r.requester_id === currentUser.id);
  const myTasks = tasks.filter((tk) => tk.volunteer_id === currentUser.id);
  const myCerts = certificates.filter((c) => c.user_id === currentUser.id);
  const myNotifs = notifications.filter((n) => n.user_id === currentUser.id);

  const activeDonations = myDonations.filter((d) =>
    ['pending_verification', 'available', 'requested', 'accepted', 'picked_up'].includes(d.status)
  );
  const deliveredDonations = myDonations.filter((d) => d.status === 'delivered');
  const impact = calculateFoodImpact(
    deliveredDonations.reduce((acc, d) => acc + Number(d.quantity_kg), 0),
    deliveredDonations.reduce((acc, d) => acc + d.servings, 0)
  );
  const rewardLevel = getRewardLevel(currentUser.reward_points);

  const isDonationEditable = (d: Donation) =>
    !['picked_up', 'delivered', 'expired', 'rejected', 'cancelled'].includes(d.status);

  const isDonationDeletable = (d: Donation) => {
    if (['accepted', 'picked_up', 'delivered'].includes(d.status)) return false;
    return !tasks.some(
      (tk) =>
        tk.donation_id === d.id &&
        ['assigned', 'en_route_pickup', 'picked_up', 'out_for_delivery', 'delivered'].includes(tk.status)
    );
  };

  const openEditModal = (d: Donation) => {
    setEditingDonation(d);
    setEditForm({
      food_name: d.food_name,
      category: d.category,
      quantity_kg: d.quantity_kg,
      quantity_label: d.quantity_label,
      servings: d.servings,
      prepared_at: toLocalDatetimeInput(d.prepared_at),
      best_before: toLocalDatetimeInput(d.best_before),
      pickup_address: d.pickup_address,
      city: d.city,
      description: d.description,
    });
    setActionMsg(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDonation) return;
    setEditSaving(true);
    const res = await updateDonation(editingDonation.id, {
      ...editForm,
      prepared_at: new Date(editForm.prepared_at).toISOString(),
      best_before: new Date(editForm.best_before).toISOString(),
    });
    setEditSaving(false);
    if (res.error) setActionMsg({ type: 'err', text: res.error });
    else {
      setEditingDonation(null);
      setActionMsg({
        type: 'ok',
        text: res.flagged ? 'Donation updated and sent for safety verification.' : 'Donation updated successfully.',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDonation) return;
    setDeleteLoading(true);
    const res = await deleteDonation(deletingDonation.id);
    setDeleteLoading(false);
    setDeletingDonation(null);
    if (res.error) setActionMsg({ type: 'err', text: res.error });
    else setActionMsg({ type: 'ok', text: 'Donation deleted successfully.' });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateProfile({ ...profileForm, theme_preference: theme }, avatarFile);
    if (!res.error) {
      setLanguage(profileForm.language_preference);
      setAvatarFile(null);
      setSavedMsg('Profile & preferences saved.');
      setTimeout(() => setSavedMsg(null), 2500);
    } else {
      setSavedMsg(res.error);
    }
  };

  const statusChart = [
    { label: 'Available', count: donations.filter((d) => d.status === 'available').length, color: 'bg-[#143D2B]' },
    { label: 'In Progress', count: donations.filter((d) => ['requested', 'accepted', 'picked_up'].includes(d.status)).length, color: 'bg-[#C65D32]' },
    { label: 'Delivered', count: donations.filter((d) => d.status === 'delivered').length, color: 'bg-indigo-500' },
    { label: 'Pending Review', count: donations.filter((d) => d.status === 'pending_verification').length, color: 'bg-amber-500' },
  ];
  const maxChart = Math.max(1, ...statusChart.map((c) => c.count));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sidebar */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="foodloop-card p-5 space-y-3">
            <div className="flex items-center gap-3">
              {currentUser.avatar_url ? (
                <img
                  src={currentUser.avatar_url}
                  alt={currentUser.full_name}
                  className="h-12 w-12 rounded-2xl object-cover border border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732]"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEE7DC] dark:bg-[#1B221E] text-lg font-extrabold text-[#C65D32]">
                  {currentUser.full_name.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <span className="inline-block rounded-full bg-[#EEE7DC] dark:bg-[#1B221E] dark:bg-[#C65D32]/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#C65D32]">
                  {t(`role.${activeRole}`)}
                </span>
                <h2 className="mt-1 text-base font-extrabold text-[#20251F] dark:text-[#FBF8F3] truncate">
                  {currentUser.full_name}
                </h2>
                <p className="text-xs text-[#525E55] dark:text-[#AAB5AD] truncate">{currentUser.city || 'India'}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-xl bg-[#143D2B] dark:bg-[#143D2B]/30 p-2">
                <div className="text-xs font-extrabold text-white">{currentUser.reward_points}</div>
<div className="text-[10px] font-semibold text-white">Points</div>
              </div>
              <div className={`rounded-xl p-2 ${rewardLevel.color}`}>
                <div className="text-xs font-extrabold">{rewardLevel.name}</div>
                <div className="text-[10px] font-semibold opacity-80">Tier</div>
              </div>
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 p-2">
                <div className="text-xs font-extrabold text-amber-600">
                  {badges.filter((b) => currentUser.reward_points >= b.points_required).length}
                </div>
                <div className="text-[10px] font-semibold text-[#525E55] dark:text-[#AAB5AD]">Badges</div>
              </div>
            </div>
          </div>

          {currentUser.role === 'admin' && (
            <div className="foodloop-card p-4 space-y-2 border-[#C65D32]/30 dark:border-[#C65D32]/40">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#C65D32]">
                <Shield className="w-3.5 h-3.5" /> Founder Role Switcher
              </div>
              <select
                aria-label="Preview user role"
                value={previewRole || 'admin'}
                onChange={(e) => {
                  const val = e.target.value;
                  setPreviewRole(val === 'admin' ? null : (val as PublicUserRole));
                }}
                className="input-field !py-1.5 !text-xs"
              >
                <option value="admin">Super Admin (Full Mode)</option>
                <option value="restaurant">Preview: Restaurant</option>
                <option value="hotel">Preview: Hotel</option>
                <option value="ngo">Preview: NGO</option>
                <option value="volunteer">Preview: Volunteer</option>
                <option value="individual_donor">Preview: Individual Donor</option>
                <option value="recipient">Preview: Recipient</option>
              </select>
            </div>
          )}

          <nav className="foodloop-card p-2 space-y-1" aria-label="Dashboard navigation">
            {[
              { id: 'overview', label: t('dash.overview'), icon: LayoutDashboard },
              { id: 'activity', label: isDonor ? t('dash.myDonations') : t('dash.myActivity'), icon: Package },
              { id: 'certificates', label: t('dash.certificates'), icon: Award },
              { id: 'notifications', label: `${t('dash.notifications')} (${myNotifs.filter((n) => !n.is_read).length})`, icon: Bell },
              { id: 'settings', label: t('dash.settings'), icon: Settings },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as Tab)}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#C65D32] text-white'
                    : 'text-slate-600 dark:text-neutral-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <item.icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            ))}

            {(isVolunteer || isAdminMode) && (
              <Link
                to="/volunteer"
               className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#20251F] dark:text-white hover:bg-emerald-50 dark:hover:bg-[#143D2B]/30"
              >
                <Truck className="w-4 h-4" /> Open Volunteer Hub
              </Link>
            )}
            {isAdminMode && (
              <Link
                to="/admin"
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#C65D32] hover:bg-rose-50 dark:hover:bg-[#C65D32]/15"
              >
                <BarChart3 className="w-4 h-4" /> Super Admin Command Center
              </Link>
            )}
          </nav>
        </aside>

        {/* Main Panel */}
        <main className="lg:col-span-9 space-y-6">
          {!isOrgApproved && !previewRole && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 p-4 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
              <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-extrabold">
                  Organisation Status: {myOrganisation?.verified_status.replace('_', ' ').toUpperCase() || 'PENDING'}
                </div>
                <p>{t('org.pendingBanner')}</p>
                {myOrganisation?.admin_notes && <p className="font-semibold">Admin Note: {myOrganisation.admin_notes}</p>}
              </div>
            </div>
          )}

          {actionMsg && (
            <div
              className={`rounded-xl px-4 py-3 text-xs font-bold ${
                actionMsg.type === 'ok'
                  ? 'bg-[#143D2B] text-[#DCE7DF] border border-[#C6D5CA]'
                  : 'bg-rose-50 text-rose-700 border border-[#C65D32]/30'
              }`}
            >
              {actionMsg.text}
            </div>
          )}

          {tab === 'overview' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-extrabold text-[#20251F] dark:text-[#FBF8F3]">
                  {t(`role.${activeRole}`)} {t('nav.dashboard')}
                </h1>
                <div className="flex flex-wrap gap-2">
                  {(isDonor || isNgo) && (isOrgApproved || previewRole) && (
                    <Link to="/donate" className="btn-primary !text-xs">
                      <HeartHandshake className="w-4 h-4" /> + Donate Food
                    </Link>
                  )}
                  {(isNgo || isRecipient || isAdminMode) && (
                    <Link to="/find-food" className="btn-secondary !text-xs">
                      Browse Available Food
                    </Link>
                  )}
                  {isVolunteer && (
                    <Link to="/volunteer" className="btn-secondary !text-xs">
                      <Truck className="w-4 h-4" /> Open Volunteer Hub
                    </Link>
                  )}
                </div>
              </div>

              {/* Role-Specific Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {isDonor ? (
                  <>
                    <div className="foodloop-card p-4">
                      <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">Total Donations</div>
                      <div className="text-2xl font-extrabold text-[#C65D32] mt-1">{myDonations.length}</div>
                    </div>
                    <div className="foodloop-card p-4">
                      <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">Active Listings</div>
                      <div className="text-2xl font-extrabold text-[#143D2B] dark:text-[#DCE7DF] mt-1">{activeDonations.length}</div>
                    </div>
                    <div className="foodloop-card p-4">
                      <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">Verified Delivered</div>
                      <div className="text-2xl font-extrabold text-indigo-600 mt-1">{deliveredDonations.length}</div>
                    </div>
                    <div className="foodloop-card p-4">
                      <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">Verified Meals</div>
                      <div className="text-2xl font-extrabold text-[#20251F] dark:text-[#FBF8F3] mt-1">{impact.mealsRescued}</div>
                    </div>
                  </>
                ) : isVolunteer ? (
                  <>
                    <div className="foodloop-card p-4">
                      <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">Open Assignments</div>
                      <div className="text-2xl font-extrabold text-[#C65D32] mt-1">
                        {tasks.filter((tk) => tk.status === 'open').length}
                      </div>
                    </div>
                    <div className="foodloop-card p-4">
                      <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">Active Deliveries</div>
                      <div className="text-2xl font-extrabold text-[#143D2B] dark:text-[#DCE7DF] mt-1">
                        {myTasks.filter((tk) => tk.status !== 'delivered' && tk.status !== 'cancelled').length}
                      </div>
                    </div>
                    <div className="foodloop-card p-4">
                      <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">Completed</div>
                      <div className="text-2xl font-extrabold text-indigo-600 mt-1">
                        {myTasks.filter((tk) => tk.status === 'delivered').length}
                      </div>
                    </div>
                    <div className="foodloop-card p-4">
                      <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">Volunteer Points</div>
                      <div className="text-2xl font-extrabold text-amber-600 mt-1">{currentUser.reward_points}</div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="foodloop-card p-4">
                      <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">Available Food</div>
                      <div className="text-2xl font-extrabold text-[#143D2B] dark:text-[#DCE7DF] mt-1">
                        {donations.filter((d) => d.status === 'available').length}
                      </div>
                    </div>
                    <div className="foodloop-card p-4">
                      <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">My Requests</div>
                      <div className="text-2xl font-extrabold text-[#C65D32] mt-1">{myRequests.length}</div>
                    </div>
                    <div className="foodloop-card p-4">
                      <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">Accepted</div>
                      <div className="text-2xl font-extrabold text-indigo-600 mt-1">
                        {myRequests.filter((r) => r.status === 'accepted' || r.status === 'fulfilled').length}
                      </div>
                    </div>
                    <div className="foodloop-card p-4">
                      <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">Status</div>
                      <div className="text-sm font-extrabold text-[#FBF8F3] dark:text-white mt-2 capitalize">
                        {isNgo && myOrganisation ? myOrganisation.verified_status : currentUser.is_verified ? 'Verified' : 'Active'}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="foodloop-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">Food Rescue Pipeline Overview</h2>
                  <span className="text-xs text-[#626E64] dark:text-[#96A299]">Live records</span>
                </div>
                <div className="space-y-3">
                  {statusChart.map((bar) => (
                    <div key={bar.label} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span>{bar.label}</span>
                        <span>{bar.count}</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#FFFCF6] dark:bg-[#1F2421] dark:bg-[#2A312D] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${bar.color} transition-all duration-500`}
                          style={{ width: `${Math.round((bar.count / maxChart) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {isDonor && (
                <div className="foodloop-card p-6 space-y-4">
                  <h2 className="text-base font-bold">Incoming Food Rescue Requests</h2>
                  {incomingRequests.length === 0 ? (
                    <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">No requests yet for your listed donations.</p>
                  ) : (
                    <div className="space-y-3">
                      {incomingRequests.map((req) => (
                        <div
                          key={req.id}
                          className="rounded-xl border border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-sm font-bold">{req.donation_food_name || 'Food Donation'}</div>
                            <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                              Requested by <strong>{req.requester_name}</strong> ({req.servings_requested} servings) •{' '}
                              {(req.delivery_method || 'volunteer_delivery').replace(/_/g, ' ')} • {req.pickup_notes}
                            </div>
                          </div>
                          {req.status === 'pending' ? (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={busyId === req.id}
                                onClick={async () => {
                                  setBusyId(req.id);
                                  const res = await updateRequestStatus(req.id, 'accepted', req.delivery_method);
                                  setBusyId(null);
                                  setActionMsg(
                                    res.error
                                      ? { type: 'err', text: res.error }
                                      : { type: 'ok', text: 'Request accepted and delivery workflow started.' }
                                  );
                                }}
                                className="btn-secondary !px-3 !py-1.5 !text-xs"
                              >
                                <Check className="w-3.5 h-3.5" /> {t('common.approve')}
                              </button>
                              <button
                                type="button"
                                disabled={busyId === req.id}
                                onClick={async () => {
                                  setBusyId(req.id);
                                  const res = await updateRequestStatus(req.id, 'rejected');
                                  setBusyId(null);
                                  setActionMsg(
                                    res.error
                                      ? { type: 'err', text: res.error }
                                      : { type: 'ok', text: 'Request declined.' }
                                  );
                                }}
                                className="btn-outline !px-3 !py-1.5 !text-xs text-rose-600"
                              >
                                <X className="w-3.5 h-3.5" /> {t('common.reject')}
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs font-bold uppercase text-[#143D2B] dark:text-[#DCE7DF]">{req.status}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {tab === 'activity' && (
            <div className="space-y-6">
              {(isDonor || (myDonations.length > 0 && !isRecipient && !isVolunteer)) && (
                <div className="foodloop-card p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold">My Donations</h2>
                    {(isOrgApproved || previewRole) && (
                      <Link to="/donate" className="btn-primary !py-1.5 !px-3 !text-xs">+ Add Donation</Link>
                    )}
                  </div>
                  {myDonations.length === 0 ? (
                    <p className="text-sm text-[#525E55] dark:text-[#AAB5AD]">You have not created any donations yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {myDonations.map((d) => {
                        const editable = isDonationEditable(d);
                        const deletable = isDonationDeletable(d);
                        const directDeliveryReady =
                          d.status === 'accepted' && d.delivery_method && d.delivery_method !== 'volunteer_delivery';
                        const relatedTask =
                          ['accepted', 'picked_up'].includes(d.status) &&
                          (!d.delivery_method || d.delivery_method === 'volunteer_delivery')
                            ? tasks.find((tk) => tk.donation_id === d.id)
                            : undefined;
                        return (
                          <div
                            key={d.id}
                            className="rounded-xl border border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] p-4 space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Link to={`/food/${d.id}`} className="font-bold text-sm hover:text-[#C65D32] truncate">
                                    {d.food_name}
                                  </Link>
                                  <StatusBadge status={d.status} />
                                </div>
                                <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                                  {d.servings} servings • {d.quantity_kg} kg • {d.city} • Best before{' '}
                                  {new Date(d.best_before).toLocaleString('en-IN', {
                                    day: 'numeric',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {directDeliveryReady && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await completeDirectDelivery(d.id);
                                      setActionMsg(
                                        res.error
                                          ? { type: 'err', text: res.error }
                                          : { type: 'ok', text: 'Direct handover marked as delivered!' }
                                      );
                                    }}
                                    className="btn-secondary !px-3 !py-1.5 !text-xs"
                                  >
                                    Confirm Handover
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={!editable}
                                  onClick={() => openEditModal(d)}
                                  className="btn-outline !px-3 !py-1.5 !text-xs"
                                  title={editable ? 'Edit donation' : 'Completed or expired donations cannot be edited'}
                                >
                                  <Pencil className="w-3.5 h-3.5" /> {t('common.edit')}
                                </button>
                                <button
                                  type="button"
                                  disabled={!deletable}
                                  onClick={() => setDeletingDonation(d)}
                                  className="btn-outline !px-3 !py-1.5 !text-xs text-rose-600 border-[#C65D32]/30 dark:border-[#C65D32]/40"
                                  title={deletable ? 'Delete donation' : 'Cannot delete completed or active deliveries'}
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> {t('common.delete')}
                                </button>
                              </div>
                            </div>
                            {relatedTask && <DeliveryTimeline task={relatedTask} compact />}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {(isNgo || isRecipient || isAdminMode || myRequests.length > 0) && (() => {
                const activeRequests = myRequests.filter(
                  (r) => r.status === 'pending' || r.status === 'accepted'
                );
                const historyRequests = myRequests.filter(
                  (r) => r.status === 'fulfilled' || r.status === 'cancelled' || r.status === 'rejected'
                );

                const REQUEST_STEPS = [
                  { key: 'submitted', label: 'Request Submitted' },
                  { key: 'awaiting', label: 'Awaiting Approval' },
                  { key: 'approved', label: 'Approved – Finding Volunteer' },
                  { key: 'assigned', label: 'Volunteer Assigned' },
                  { key: 'pickup', label: 'Pickup in Progress' },
                  { key: 'on_the_way', label: 'On the Way' },
                  { key: 'delivered', label: 'Delivered' },
                ] as const;

                const getRequestStage = (r: (typeof myRequests)[number], task?: (typeof tasks)[number], don?: (typeof donations)[number]) => {
                  if (don?.status === 'delivered' || r.status === 'fulfilled' || task?.status === 'delivered') {
                    return { index: 6, title: 'Delivered', msg: 'Your food rescue has been delivered. Please confirm receipt if you have not yet.' };
                  }
                  if (task?.status === 'out_for_delivery') {
                    return { index: 5, title: 'On the Way', msg: 'Your volunteer is on the way with your food!' };
                  }
                  if (task?.status === 'picked_up' || task?.status === 'en_route_pickup' || don?.status === 'picked_up') {
                    return { index: 4, title: 'Pickup in Progress', msg: 'Your volunteer is collecting the food from the donor.' };
                  }
                  if (task?.volunteer_id && task.status === 'assigned') {
                    return { index: 3, title: 'Volunteer Assigned', msg: `${task.volunteer_name || 'A volunteer'} has accepted your delivery assignment.` };
                  }
                  if (r.status === 'accepted') {
                    if (r.delivery_method && r.delivery_method !== 'volunteer_delivery') {
                      return { index: 2, title: `Approved (${r.delivery_method.replace(/_/g, ' ')})`, msg: 'Your request is approved! Proceed with the selected pickup/handover method.' };
                    }
                    return { index: 2, title: 'Approved – Finding a Volunteer', msg: 'Your request has been approved and FoodLoop is finding a nearby volunteer.' };
                  }
                  return { index: 1, title: 'Awaiting Approval', msg: 'Your request was submitted successfully and is awaiting donor or admin approval.' };
                };

                return (
                  <div className="space-y-6">
                    {/* MY CURRENT REQUESTS */}
                    <div className="foodloop-card p-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-lg font-extrabold tracking-tight text-[#20251F] dark:text-[#FBF8F3] uppercase">
                            My Current Requests
                          </h2>
                          <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                            Live status tracker connected to your FoodLoop requests &amp; deliveries.
                          </p>
                        </div>
                        <span className="rounded-full bg-[#C65D32]/10 px-3 py-1 text-xs font-bold text-[#C65D32]">
                          {activeRequests.length} Active
                        </span>
                      </div>

                      {activeRequests.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] p-6 text-center space-y-2">
                          <p className="text-sm font-semibold text-[#143D2B] dark:text-[#DCE7DF] dark:text-[#1F2421]">No active food requests right now.</p>
                          <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">Browse available surplus food to submit a request and track it here.</p>
                          <Link to="/find-food" className="btn-primary !py-1.5 !px-3.5 !text-xs inline-flex mt-1">
                            Browse Available Food
                          </Link>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {activeRequests.map((r) => {
                            const task = tasks.find((tk) => tk.donation_id === r.donation_id);
                            const don = donations.find((d) => d.id === r.donation_id);
                            const stage = getRequestStage(r, task, don);
                            const isDirectCollection =
                              r.status === 'accepted' &&
                              (r.delivery_method === 'self_pickup' || r.delivery_method === 'ngo_collection');
                            return (
                              <div key={r.id} className="rounded-2xl border border-[#E8DFD2] dark:border-neutral-700 bg-[#FBF8F3]/40 dark:bg-[#1E1E1E] p-4 sm:p-5 space-y-4">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="space-y-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-extrabold text-base text-[#20251F] dark:text-[#FBF8F3]">
                                        {r.donation_food_name || don?.food_name || 'Food Rescue Request'}
                                      </span>
                                      <span className="rounded-full bg-[#C65D32]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#C65D32]">
                                        {stage.title}
                                      </span>
                                    </div>
                                    <div className="text-xs text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">
                                      <strong>{r.servings_requested} servings</strong> • {(r.delivery_method || 'volunteer_delivery').replace(/_/g, ' ')} • Requested{' '}
                                      {new Date(r.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                    </div>
                                    {(don?.pickup_address || r.pickup_notes) && (
                                      <div className="text-[11px] text-[#525E55] dark:text-[#AAB5AD] space-y-0.5 pt-0.5">
                                        {don?.pickup_address && <div><strong>Pickup:</strong> {don.pickup_address}{don.city ? `, ${don.city}` : ''}</div>}
                                        {r.pickup_notes && <div><strong>Delivery / Notes:</strong> {r.pickup_notes}</div>}
                                      </div>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    {r.status === 'pending' && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const res = await cancelFoodRequest(r.id);
                                          setActionMsg(
                                            res.error
                                              ? { type: 'err', text: res.error }
                                              : { type: 'ok', text: 'Pending request cancelled.' }
                                          );
                                        }}
                                        className="btn-outline !px-2.5 !py-1 !text-xs text-rose-600"
                                      >
                                        Cancel Request
                                      </button>
                                    )}
                                    {isDirectCollection && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const res = await completeDirectDelivery(r.donation_id);
                                          setActionMsg(
                                            res.error
                                              ? { type: 'err', text: res.error }
                                              : { type: 'ok', text: 'Collection confirmed as delivered!' }
                                          );
                                        }}
                                        className="btn-secondary !px-2.5 !py-1 !text-xs"
                                      >
                                        Confirm Collected
                                      </button>
                                    )}
                                    {don?.status === 'delivered' && !don.recipient_confirmed_at && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const res = await confirmRecipientReceipt(r.donation_id);
                                          setActionMsg(
                                            res.error
                                              ? { type: 'err', text: res.error }
                                              : { type: 'ok', text: 'Receipt confirmed! Thank you.' }
                                          );
                                        }}
                                        className="btn-secondary !px-2.5 !py-1 !text-xs"
                                      >
                                        Confirm Receipt
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setComplaintTarget({ type: 'delivery', id: r.donation_id })}
                                      className="btn-outline !px-2.5 !py-1 !text-xs text-amber-700"
                                    >
                                      <Flag className="w-3 h-3" /> Report Issue
                                    </button>
                                  </div>
                                </div>

                                <div className="rounded-xl bg-white dark:bg-[#141715] border border-[#E8DFD2] dark:border-neutral-700 px-3.5 py-2.5 text-xs font-medium text-[#1F2421] dark:text-neutral-200">
                                  {stage.msg}
                                </div>

                                {/* 7-Stage Visual Progress Tracker */}
                                <div className="grid grid-cols-7 gap-1 pt-1 overflow-x-auto">
                                  {REQUEST_STEPS.map((step, idx) => {
                                    const done = stage.index >= idx;
                                    const current = stage.index === idx;
                                    return (
                                      <div key={step.key} className="flex flex-col items-center text-center gap-1 min-w-[48px]">
                                        <div
                                          className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold transition-all ${
                                            done
                                              ? 'bg-[#C65D32] text-white'
                                              : 'bg-white dark:bg-[#1F2421] border border-[#D8CCBC] dark:border-neutral-700 text-[#5A645B] dark:text-neutral-400'
                                          } ${current ? 'ring-4 ring-[#C65D32]/20' : ''}`}
                                        >
                                          {idx + 1}
                                        </div>
                                        <span className={`text-[9px] leading-tight font-semibold ${done ? 'text-[#20251F] dark:text-[#FBF8F3]' : 'text-[#5A645B] dark:text-neutral-400'}`}>
                                          {step.label}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>

                                {task && r.status === 'accepted' && <DeliveryTimeline task={task} compact />}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* REQUEST HISTORY */}
                    <div className="foodloop-card p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h2 className="text-lg font-bold">Request History</h2>
                        <span className="text-xs font-semibold text-[#525E55] dark:text-[#AAB5AD]">{historyRequests.length} records</span>
                      </div>
                      {historyRequests.length === 0 ? (
                        <p className="text-sm text-[#525E55] dark:text-[#AAB5AD]">No completed or past food requests yet.</p>
                      ) : (
                        <div className="space-y-3">
                          {historyRequests.map((r) => {
                            const don = donations.find((d) => d.id === r.donation_id);
                            return (
                              <div key={r.id} className="rounded-xl border border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] p-4 flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <div className="font-bold text-sm">{r.donation_food_name || don?.food_name || 'Food Request'}</div>
                                  <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                                    {r.servings_requested} servings • {(r.delivery_method || 'volunteer_delivery').replace(/_/g, ' ')} •{' '}
                                    {new Date(r.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  {don?.status === 'delivered' && !don.recipient_confirmed_at && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const res = await confirmRecipientReceipt(r.donation_id);
                                        setActionMsg(
                                          res.error
                                            ? { type: 'err', text: res.error }
                                            : { type: 'ok', text: 'Receipt confirmed! Thank you.' }
                                        );
                                      }}
                                      className="btn-secondary !px-2.5 !py-1 !text-xs"
                                    >
                                      Confirm Receipt
                                    </button>
                                  )}
                                  {don?.recipient_confirmed_at && (
                                    <span className="text-xs font-bold text-[#143D2B] dark:text-[#DCE7DF]">Receipt Confirmed ✓</span>
                                  )}
                                  <span className="rounded-full bg-[#FFFCF6] dark:bg-[#1F2421] dark:bg-[#2A312D] px-3 py-1 text-xs font-bold uppercase">
                                    {r.status}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {tab === 'certificates' && (
            <div className="foodloop-card p-6 space-y-4">
              <h2 className="text-lg font-bold">Verified Gratitude Certificates</h2>
              {myCerts.length === 0 ? (
                <p className="text-sm text-[#525E55] dark:text-[#AAB5AD]">
                  Certificates are issued once your donation or rescue delivery is verified as completed.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {myCerts.map((cert) => (
                    <div key={cert.id} className="rounded-2xl border border-amber-300/70 dark:border-slate-700 bg-[#FFFDF7] dark:bg-slate-800/50 p-5 space-y-3">
                      <div className="text-xs font-mono text-[#064E3B] dark:text-[#DCE7DF] font-bold">
                        {cert.certificate_number}
                      </div>
                      <div className="font-bold text-base">{cert.food_name}</div>
                      <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                        {cert.servings} meals rescued • {cert.quantity_kg} kg • {(Number(cert.quantity_kg) * 2.5).toFixed(1)} kg CO₂e
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => downloadDonationCertificate(cert)}
                          className="btn-primary !text-xs flex-1"
                        >
                          <Download className="w-3.5 h-3.5" /> Download / Print A4
                        </button>
                        <Link
                          to={`/verify-certificate/${cert.certificate_number}`}
                          className="btn-outline !text-xs"
                        >
                          Verify
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="foodloop-card p-6 space-y-3">
              <h2 className="text-lg font-bold">Notifications Centre</h2>
              {myNotifs.length === 0 ? (
                <p className="text-sm text-[#525E55] dark:text-[#AAB5AD]">No notifications yet.</p>
              ) : (
                myNotifs.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => markNotificationRead(n.id)}
                    className={`rounded-xl p-4 border cursor-pointer ${
                      n.is_read
                        ? 'border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] opacity-75'
                        : 'border-[#C65D32]/30 bg-[#FBF8F3] dark:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm !text-[#20251F] dark:!text-[#FBF8F3]">{n.title}</span>                      <span className="text-[10px] text-[#626E64] dark:text-[#96A299]">
                        {new Date(n.created_at).toLocaleString('en-IN')}
                      </span>
                    </div>
                  <div className="text-xs !text-[#143D2B] dark:!text-[#DCE7DF] mt-1">{n.message}</div>                 </div>
                ))
              )}
            </div>
          )}

          {tab === 'settings' && (
            <form onSubmit={handleSaveProfile} className="foodloop-card p-6 space-y-4 max-w-xl">
              <h2 className="text-lg font-bold">Profile &amp; Personalisation Settings</h2>

              <div className="flex items-center gap-4">
                {currentUser.avatar_url ? (
                  <img src={currentUser.avatar_url} alt="Avatar" className="h-14 w-14 rounded-2xl object-cover" />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEE7DC] dark:bg-[#1B221E] text-xl font-extrabold text-[#C65D32]">
                    {currentUser.full_name.charAt(0)}
                  </div>
                )}
                <label className="btn-outline !text-xs cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  <span>{avatarFile ? avatarFile.name : 'Upload Profile Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setAvatarFile(e.target.files?.[0] ?? null)}
                    className="sr-only"
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">{t('auth.fullName')}</label>
                <input
                  type="text"
                  required
                  value={profileForm.full_name}
                  onChange={(e) => setProfileForm((p) => ({ ...p, full_name: e.target.value }))}
                  className="input-field"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('auth.phone')}</label>
                  <input
                    type="tel"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('auth.city')}</label>
                  <input
                    type="text"
                    value={profileForm.city}
                    onChange={(e) => setProfileForm((p) => ({ ...p, city: e.target.value }))}
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">{t('auth.location')}</label>
                <input
                  type="text"
                  value={profileForm.location}
                  onChange={(e) => setProfileForm((p) => ({ ...p, location: e.target.value }))}
                  className="input-field"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('auth.languagePref')}</label>
                  <select
                    value={profileForm.language_preference}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, language_preference: e.target.value as Language }))
                    }
                    className="input-field"
                  >
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>{l.nativeName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Theme Preference</label>
                  <select
                    value={theme}
                    onChange={(e) => setThemeMode(e.target.value as 'light' | 'dark')}
                    className="input-field"
                  >
                    <option value="light">Light Mode</option>
                    <option value="dark">Dark Mode</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 pt-1 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileForm.notify_realtime}
                    onChange={(e) => setProfileForm((p) => ({ ...p, notify_realtime: e.target.checked }))}
                    className="accent-[#143D2B]"
                  />
                  <span>Enable real-time rescue &amp; delivery notifications</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileForm.notify_email}
                    onChange={(e) => setProfileForm((p) => ({ ...p, notify_email: e.target.checked }))}
                    className="accent-[#143D2B]"
                  />
                  <span>Enable email activity &amp; approval alerts</span>
                </label>
              </div>

              {savedMsg && (
                <p className="text-xs font-bold text-[#143D2B] dark:text-[#DCE7DF] flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {savedMsg}
                </p>
              )}
              <button type="submit" className="btn-primary">{t('common.save')}</button>
            </form>
          )}
        </main>
      </div>

      {/* Edit Donation Modal */}
      {editingDonation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs overflow-y-auto" role="dialog" aria-modal="true">
          <form onSubmit={handleSaveEdit} className="foodloop-card w-full max-w-xl p-6 space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">Edit Donation</h3>
              <button type="button" onClick={() => setEditingDonation(null)} className="text-xs text-[#626E64] dark:text-[#96A299]">
                {t('common.close')}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">{t('donate.foodName')}</label>
                <input type="text" required value={editForm.food_name} onChange={(e) => setEditForm((p) => ({ ...p, food_name: e.target.value }))} className="input-field" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('donate.category')}</label>
                <select value={editForm.category} onChange={(e) => setEditForm((p) => ({ ...p, category: e.target.value as DonationCategory }))} className="input-field">
                  <option value="cooked_meals">{t('cat.cooked_meals')}</option>
                  <option value="rice_and_grains">{t('cat.rice_and_grains')}</option>
                  <option value="fruits">{t('cat.fruits')}</option>
                  <option value="vegetables">{t('cat.vegetables')}</option>
                  <option value="bakery_products">{t('cat.bakery_products')}</option>
                  <option value="packaged_food">{t('cat.packaged_food')}</option>
                  <option value="other">{t('cat.other')}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">{t('donate.quantityKg')}</label>
                <input type="number" step={0.5} min={0.5} required value={editForm.quantity_kg} onChange={(e) => setEditForm((p) => ({ ...p, quantity_kg: Number(e.target.value) }))} className="input-field" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('donate.servings')}</label>
                <input type="number" min={1} required value={editForm.servings} onChange={(e) => setEditForm((p) => ({ ...p, servings: Number(e.target.value) }))} className="input-field" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Package Label</label>
                <input type="text" required value={editForm.quantity_label} onChange={(e) => setEditForm((p) => ({ ...p, quantity_label: e.target.value }))} className="input-field" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">{t('donate.preparedAt')}</label>
                <input type="datetime-local" required value={editForm.prepared_at} onChange={(e) => setEditForm((p) => ({ ...p, prepared_at: e.target.value }))} className="input-field" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('donate.bestBefore')}</label>
                <input type="datetime-local" required value={editForm.best_before} onChange={(e) => setEditForm((p) => ({ ...p, best_before: e.target.value }))} className="input-field" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">{t('donate.pickupAddress')}</label>
                <input type="text" required value={editForm.pickup_address} onChange={(e) => setEditForm((p) => ({ ...p, pickup_address: e.target.value }))} className="input-field" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('auth.city')}</label>
                <input type="text" required value={editForm.city} onChange={(e) => setEditForm((p) => ({ ...p, city: e.target.value }))} className="input-field" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">{t('donate.description')}</label>
              <textarea rows={3} required value={editForm.description} onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))} className="input-field" />
            </div>

            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setEditingDonation(null)} className="btn-outline flex-1">{t('common.cancel')}</button>
              <button type="submit" disabled={editSaving} className="btn-primary flex-1">{editSaving ? t('common.loading') : t('common.save')}</button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Popup */}
      {deletingDonation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
          <div className="foodloop-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-lg font-extrabold text-[#20251F] dark:text-[#FBF8F3]">Delete Donation?</h3>
                <p className="text-xs text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300 mt-1">
                  Are you sure you want to permanently delete <strong>{deletingDonation.food_name}</strong>? This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setDeletingDonation(null)} className="btn-outline flex-1">{t('common.cancel')}</button>
              <button type="button" disabled={deleteLoading} onClick={handleConfirmDelete} className="btn-primary !bg-rose-600 flex-1">
                {deleteLoading ? t('common.loading') : t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submit Complaint Modal */}
      {complaintTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await submitComplaint({
                target_type: complaintTarget.type,
                target_id: complaintTarget.id,
                subject: complaintSubject,
                description: complaintDesc,
              });
              setComplaintTarget(null);
              setComplaintDesc('');
              setActionMsg(
                res.error
                  ? { type: 'err', text: res.error }
                  : { type: 'ok', text: 'Complaint submitted to Super Admin.' }
              );
            }}
            className="foodloop-card w-full max-w-md p-6 space-y-4"
          >
            <h3 className="text-lg font-extrabold">Report Delivery / Food Issue</h3>
            <select value={complaintSubject} onChange={(e) => setComplaintSubject(e.target.value)} className="input-field">
              <option value="Food not received">Food not received</option>
              <option value="Food damaged">Food damaged</option>
              <option value="Incorrect quantity">Incorrect quantity</option>
              <option value="Delivery delays">Delivery delays</option>
              <option value="Volunteer problem">Volunteer problem</option>
              <option value="Donor problem">Donor problem</option>
              <option value="Other delivery issue">Other delivery issue</option>
            </select>
            <textarea
              rows={3}
              required
              value={complaintDesc}
              onChange={(e) => setComplaintDesc(e.target.value)}
              placeholder="Describe the issue for Super Admin review..."
              className="input-field"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setComplaintTarget(null)} className="btn-outline flex-1">Cancel</button>
              <button type="submit" className="btn-primary flex-1">Submit Report</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
