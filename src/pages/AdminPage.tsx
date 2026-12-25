import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Award,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  FileWarning,
  HeartHandshake,
  LayoutDashboard,
  MessageSquareHeart,
  Package,
  Search,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  Truck,
  Users,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Logo } from '../components/Logo';
import { StatusBadge } from '../components/StatusBadge';
import { DeliveryTimeline } from '../components/DeliveryTimeline';
import { downloadDonationCertificate } from '../utils/certificateGenerator';
import type { AuditLog, DeliveryMethod, PublicUserRole } from '../types';

type AdminSection =
  | 'overview'
  | 'users'
  | 'organisations'
  | 'pending_approvals'
  | 'donations'
  | 'food_requests'
  | 'volunteers'
  | 'deliveries'
  | 'complaints'
  | 'rewards'
  | 'certificates'
  | 'analytics'
  | 'community'
  | 'settings';

export const AdminPage: React.FC = () => {
  const {
    t,
    currentUser,
    previewRole,
    setPreviewRole,
    users,
    organisations,
    donations,
    requests,
    tasks,
    complaints,
    certificates,
    auditLogs,
    communityPosts,
    platformSettings,
    stats,
    adminUpdateDonationStatus,
    adminVerifyOrganisation,
    adminToggleSuspendUser,
    adminAssignUserRole,
    adminResolveComplaint,
    adminAwardBonusPoints,
    adminCreateCertificate,
    adminModeratePost,
    adminUpdatePlatformSettings,
    deleteDonation,
    updateRequestStatus,
    claimVolunteerTask,
  } = useApp();

  const navigate = useNavigate();
  const [section, setSection] = useState<AdminSection>('overview');
  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [orgNotes, setOrgNotes] = useState<Record<string, string>>({});
  const [reqMethodMap, setReqMethodMap] = useState<Record<string, DeliveryMethod>>({});

  // Audit search/filter/pagination
  const [auditSearch, setAuditSearch] = useState('');
  const [auditCategory, setAuditCategory] = useState('all');
  const [auditPage, setAuditPage] = useState(1);

  // Manage All Donations filters & safe delete confirmation
  const [donSearch, setDonSearch] = useState('');
  const [donStatusFilter, setDonStatusFilter] = useState('all');
  const [donDateFilter, setDonDateFilter] = useState('');
  const [confirmDeleteDonation, setConfirmDeleteDonation] = useState<(typeof donations)[number] | null>(null);

  // Rewards form
  const [bonusUserId, setBonusUserId] = useState('');
  const [bonusPoints, setBonusPoints] = useState(50);
  const [bonusReason, setBonusReason] = useState('Founder Appreciation Milestone');

  // Certificate form (auto-populated from selected verified donation — no unexplained hardcoded numbers)
  const [certUserId, setCertUserId] = useState('');
  const [certDonationId, setCertDonationId] = useState('');
  const [certTemplate, setCertTemplate] = useState<'donor' | 'volunteer' | 'ngo'>('donor');

  // Governance Settings form
  const [settingsForm, setSettingsForm] = useState(platformSettings);
  useEffect(() => {
    setSettingsForm(platformSettings);
  }, [platformSettings]);

  if (!currentUser || currentUser.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="foodloop-card p-8 space-y-3">
          <Shield className="w-10 h-10 text-[#C65D32] mx-auto" />
          <h1 className="text-xl font-extrabold">Private Super Admin Area</h1>
          <p className="text-sm text-[#525E55] dark:text-[#AAB5AD]">
            Super Admin access is strictly protected by database-level authorization. Public users cannot self-assign admin privileges.
          </p>
        </div>
      </div>
    );
  }

  const pendingOrgs = organisations.filter(
    (o) => o.verified_status === 'pending' || o.verified_status === 'info_requested'
  );
  const volunteers = users.filter((u) => u.role === 'volunteer');
  const verifiedDonations = donations.filter((d) => d.status === 'delivered' || d.status === 'accepted' || d.status === 'picked_up');
  const selectedCertDonation = donations.find((d) => d.id === certDonationId) ?? null;

  const notify = (err?: string, okMsg = 'Action completed and recorded.') => {
    setActionMsg(err ? { type: 'err', text: err } : { type: 'ok', text: okMsg });
    setTimeout(() => setActionMsg(null), 4000);
  };

  const formatAuditDescription = (log: AuditLog): string => {
    const summary = typeof log.details?.summary === 'string' ? log.details.summary : null;
    if (summary) return summary;
    const actor = log.actor_name || users.find((u) => u.id === log.actor_id)?.full_name || 'Super Admin';
    if (log.entity_type === 'organisation') {
      const orgName =
        (log.details?.organisation_name as string) ||
        (log.details?.name as string) ||
        (log.details?.organisation as string) ||
        organisations.find((o) => o.id === log.entity_id)?.name ||
        'Organisation';
      return `${actor} updated "${orgName}" (${log.action.replace(/_/g, ' ').toLowerCase()})`;
    }
    if (log.entity_type === 'donation') {
      const food =
        (log.details?.food_name as string) ||
        donations.find((d) => d.id === log.entity_id)?.food_name ||
        'Food donation';
      return `${actor} updated "${food}" (${log.action.replace(/_/g, ' ').toLowerCase()})`;
    }
    if (log.entity_type === 'user') {
      const uName = users.find((u) => u.id === log.entity_id)?.full_name || (log.details?.email as string) || 'User';
      return `${actor} updated account "${uName}" (${log.action.replace(/_/g, ' ').toLowerCase()})`;
    }
    return `${actor} performed ${log.action.replace(/_/g, ' ').toLowerCase()} on ${log.entity_type}`;
  };

  const filteredAudits = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (auditCategory !== 'all' && log.entity_type !== auditCategory) return false;
      if (q) {
        const desc = formatAuditDescription(log).toLowerCase();
        if (!desc.includes(q) && !log.action.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [auditCategory, auditLogs, auditSearch, donations, organisations, users]);

  const AUDIT_PAGE_SIZE = 10;
  const totalAuditPages = Math.max(1, Math.ceil(filteredAudits.length / AUDIT_PAGE_SIZE));
  const pagedAudits = filteredAudits.slice((auditPage - 1) * AUDIT_PAGE_SIZE, auditPage * AUDIT_PAGE_SIZE);

  const navItems: { id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'overview', label: '1. Overview', icon: LayoutDashboard },
    { id: 'users', label: '2. Users', icon: Users, badge: users.length },
    { id: 'organisations', label: '3. Organisations', icon: Building2, badge: organisations.length },
    { id: 'pending_approvals', label: '4. Pending Approvals', icon: Clock, badge: pendingOrgs.length },
    { id: 'donations', label: '5. Donations', icon: Package, badge: donations.length },
    { id: 'food_requests', label: '6. Food Requests', icon: HeartHandshake, badge: requests.filter((r) => r.status === 'pending').length || requests.length },
    { id: 'volunteers', label: '7. Volunteers', icon: Users, badge: volunteers.length },
    { id: 'deliveries', label: '8. Deliveries', icon: Truck, badge: tasks.length },
    { id: 'complaints', label: '9. Complaints', icon: FileWarning, badge: complaints.filter((c) => c.status === 'open').length },
    { id: 'rewards', label: '10. Rewards', icon: Sparkles },
    { id: 'certificates', label: '11. Certificates', icon: Award, badge: certificates.length },
    { id: 'analytics', label: '12. Analytics', icon: BarChart3 },
    { id: 'community', label: '13. Community Mgmt', icon: MessageSquareHeart },
    { id: 'settings', label: '14. Settings', icon: Settings },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Header + Founder Role Switcher */}
      <div className="rounded-3xl bg-gradient-to-br from-[#141715] via-[#143D2B] to-[#141715] text-[#FBF8F3] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-xl border border-[#2F3732] reveal-up">
        <div className="flex items-center gap-4">
          <Logo size="md" showText={false} onDark />
          <div>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider !text-white">
  <Shield className="w-3.5 h-3.5 text-[#C65D32]" />
  Private Super Admin Command Center • Saquib Chougle
</span>

<h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mt-1.5">
  FoodLoop Founder Operations
</h1>          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 backdrop-blur-xs">
            <span className="text-[11px] font-bold !text-white">Preview Role:</span>
            <select
              aria-label="Founder role preview switcher"
              value={previewRole || 'admin'}
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'admin') {
                  setPreviewRole(null);
                } else {
                  setPreviewRole(v as PublicUserRole);
                  navigate(v === 'volunteer' ? '/volunteer' : '/dashboard');
                }
              }}
              className="text-xs font-bold bg-transparent focus:outline-none text-[#C65D32]"
            >
              <option value="admin">Super Admin (Full Console)</option>
              <option value="restaurant">Preview: Restaurant</option>
              <option value="hotel">Preview: Hotel</option>
              <option value="ngo">Preview: NGO</option>
              <option value="volunteer">Preview: Volunteer</option>
              <option value="individual_donor">Preview: Individual Donor</option>
              <option value="recipient">Preview: Food Recipient</option>
            </select>
          </div>
          <Link to="/donate" className="btn-primary !py-2 !px-3.5 !text-xs">Donate Food</Link>
          <Link to="/find-food" className="btn-secondary !py-2 !px-3.5 !text-xs">Find Food</Link>
        </div>
      </div>

      {actionMsg && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold ${
            actionMsg.type === 'ok'
              ? 'bg-[#143D2B] border-[#C6D5CA] text-[#DCE7DF]'
              : 'bg-rose-50 border-[#C65D32]/30 text-rose-700'
          }`}
        >
          {actionMsg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-3">
          <nav className="foodloop-card p-2 space-y-1" aria-label="Super Admin sections">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  section === item.id
                    ? 'bg-[#C65D32] text-white'
                    : 'text-slate-700 dark:text-neutral-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <item.icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] ${
                      section === item.id ? 'bg-white/20 text-white' : 'bg-[#FFFCF6] dark:bg-[#1F2421] dark:bg-[#2A312D] text-[#143D2B] dark:text-neutral-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </aside>

        <main className="lg:col-span-9 space-y-6">
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: 'Registered Users', val: users.length, color: 'text-[#20251F] dark:text-[#FBF8F3]' },
                  { label: 'Organisations', val: organisations.length, color: 'text-indigo-600' },
                  { label: 'Pending Approvals', val: stats.pendingApprovals, color: 'text-amber-600' },
                  { label: 'Total Donations', val: donations.length, color: 'text-[#C65D32]' },
                  { label: 'Food Rescued (kg)', val: `${stats.kgSaved} kg`, color: 'text-[#143D2B] dark:text-[#DCE7DF]' },
                  { label: 'Completed Deliveries', val: stats.completedDeliveries, color: 'text-emerald-600' },
                  { label: 'Active Volunteers', val: stats.activeVolunteers, color: 'text-sky-600' },
                  { label: 'Open Complaints', val: complaints.filter((c) => c.status === 'open').length, color: 'text-rose-600' },
                ].map((s) => (
                  <div key={s.label} className="foodloop-card p-4">
                    <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">{s.label}</div>
                    <div className={`text-2xl font-extrabold mt-1 ${s.color}`}>{s.val}</div>
                  </div>
                ))}
              </div>

              {/* Human-Readable Audit Activity Feed with Search, Filter, Pagination */}
              <div className="foodloop-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="text-base font-bold flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#C65D32]" /> Recent Platform Activities
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#626E64] dark:text-[#96A299] absolute start-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        placeholder="Search activity..."
                        value={auditSearch}
                        onChange={(e) => {
                          setAuditSearch(e.target.value);
                          setAuditPage(1);
                        }}
                        className="input-field !py-1.5 !ps-8 !text-xs !w-44"
                      />
                    </div>
                    <select
                      aria-label="Filter activity category"
                      value={auditCategory}
                      onChange={(e) => {
                        setAuditCategory(e.target.value);
                        setAuditPage(1);
                      }}
                      className="input-field !py-1.5 !text-xs !w-36"
                    >
                      <option value="all">All Categories</option>
                      <option value="organisation">Organisations</option>
                      <option value="donation">Donations</option>
                      <option value="food_request">Food Requests</option>
                      <option value="user">Users</option>
                      <option value="complaint">Complaints</option>
                    </select>
                  </div>
                </div>

                {pagedAudits.length === 0 ? (
                  <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">No matching activity records.</p>
                ) : (
                  <div className="space-y-2">
                    {pagedAudits.map((log) => (
                      <div
                        key={log.id}
                        onClick={() => {
                          if (log.entity_type === 'organisation') setSection('organisations');
                          else if (log.entity_type === 'donation') setSection('donations');
                          else if (log.entity_type === 'food_request') setSection('food_requests');
                          else if (log.entity_type === 'user') setSection('users');
                          else if (log.entity_type === 'complaint') setSection('complaints');
                        }}
                        className="rounded-xl border border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] p-3 text-xs flex items-center justify-between gap-3 hover:border-[#C65D32]/50 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="rounded-lg bg-[#EEE7DC] dark:bg-[#1B221E] dark:bg-rose-950/50 p-1.5 text-[#C65D32] shrink-0">
                            {log.entity_type === 'organisation' ? (
                              <Building2 className="w-3.5 h-3.5" />
                            ) : log.entity_type === 'food_request' ? (
                              <HeartHandshake className="w-3.5 h-3.5" />
                            ) : log.entity_type === 'user' ? (
                              <Users className="w-3.5 h-3.5" />
                            ) : (
                              <Package className="w-3.5 h-3.5" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-[#20251F] dark:text-[#FBF8F3] truncate">
                              {formatAuditDescription(log)}
                            </div>
                            <div className="text-[11px] text-[#626E64] dark:text-[#96A299] capitalize">
                              Category: {log.entity_type.replace('_', ' ')}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] text-[#626E64] dark:text-[#96A299] shrink-0">
                          {new Date(log.created_at).toLocaleString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {totalAuditPages > 1 && (
                  <div className="flex items-center justify-between pt-2 text-xs">
                    <span className="text-[#626E64] dark:text-[#96A299]">
                      Page {auditPage} of {totalAuditPages}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={auditPage <= 1}
                        onClick={() => setAuditPage((p) => p - 1)}
                        className="btn-outline !px-2.5 !py-1 !text-xs"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={auditPage >= totalAuditPages}
                        onClick={() => setAuditPage((p) => p + 1)}
                        className="btn-outline !px-2.5 !py-1 !text-xs"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'users' && (
            <div className="foodloop-card overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] bg-slate-50 dark:bg-slate-900">
                  <tr>
                    <th className="p-3.5 font-bold">User</th>
                    <th className="p-3.5 font-bold">Role</th>
                    <th className="p-3.5 font-bold">City</th>
                    <th className="p-3.5 font-bold">Points</th>
                    <th className="p-3.5 font-bold">Status</th>
                    <th className="p-3.5 font-bold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="p-3.5">
                        <div className="font-bold">{u.full_name}</div>
                        <div className="text-[11px] text-[#626E64] dark:text-[#96A299]">{u.email}</div>
                      </td>
                      <td className="p-3.5">
                        {u.role === 'admin' ? (
                          <span className="font-bold text-[#C65D32]">SUPER ADMIN</span>
                        ) : (
                          <select
                            aria-label={`Change role for ${u.full_name}`}
                            value={u.role}
                            onChange={async (e) => {
                              const r = await adminAssignUserRole(u.id, e.target.value as PublicUserRole);
                              notify(r.error, `Role updated for ${u.full_name}.`);
                            }}
                            className="input-field !py-1 !px-2 !text-[11px]"
                          >
                            {(['restaurant', 'hotel', 'ngo', 'volunteer', 'individual_donor', 'recipient'] as PublicUserRole[]).map((roleOpt) => (
                              <option key={roleOpt} value={roleOpt}>{t(`role.${roleOpt}`)}</option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="p-3.5">{u.city || '-'}</td>
                      <td className="p-3.5 font-bold">{u.reward_points}</td>
                      <td className="p-3.5">
                        {u.is_suspended ? (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 font-bold text-rose-700">Suspended</span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-700">Active</span>
                        )}
                      </td>
                      <td className="p-3.5">
                        {u.id !== currentUser.id && (
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await adminToggleSuspendUser(u.id);
                              notify(r.error, 'User status updated.');
                            }}
                            className="btn-outline !px-2.5 !py-1 !text-[11px]"
                          >
                            {u.is_suspended ? 'Reinstate' : 'Suspend'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {(section === 'organisations' || section === 'pending_approvals') && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold">
                {section === 'pending_approvals' ? 'Pending Organisation Approvals' : 'All Organisations'}
              </h2>
              {(section === 'pending_approvals' ? pendingOrgs : organisations).length === 0 ? (
                <div className="foodloop-card p-8 text-center text-sm text-[#525E55] dark:text-[#AAB5AD]">
                  No organisations in this queue.
                </div>
              ) : (
                (section === 'pending_approvals' ? pendingOrgs : organisations).map((org) => {
                  const isVerified = org.verified_status === 'verified';
                  const isRejected = org.verified_status === 'rejected';
                  const isBusy = busyId === org.id;
                  return (
                    <div key={org.id} className="foodloop-card p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="font-bold text-base flex items-center gap-2">
                            <span>{org.name}</span>
                            {isVerified && <CheckCircle2 className="w-4 h-4 text-[#143D2B] dark:text-[#DCE7DF]" />}
                          </div>
                          <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                            Type: <span className="uppercase font-bold">{org.type}</span> • {org.city} • {org.address}
                          </div>
                          <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                            FSSAI / Reg No: <strong>{org.fssai_number || org.registration_number || 'Not provided'}</strong>
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold uppercase self-start ${
                            isVerified
                              ? 'bg-[#143D2B] text-[#DCE7DF]'
                              : isRejected
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {org.verified_status.replace('_', ' ')}
                        </span>
                      </div>

                      {isVerified ? (
                        <div className="rounded-xl bg-[#143D2B] dark:bg-[#143D2B]/25 px-3.5 py-2 text-xs font-semibold text-[#DCE7DF] flex items-center justify-between">
                          <span>
                            Approved &amp; Verified{' '}
                            {org.verified_at ? `on ${new Date(org.verified_at).toLocaleDateString('en-IN')}` : ''}
                          </span>
                          <span className="text-[11px] opacity-80">Duplicate approvals prevented</span>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            placeholder="Optional review note or info request message..."
                            value={orgNotes[org.id] ?? org.admin_notes ?? ''}
                            onChange={(e) => setOrgNotes((p) => ({ ...p, [org.id]: e.target.value }))}
                            className="input-field !py-1.5 !text-xs flex-1"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyId(org.id);
                              const r = await adminVerifyOrganisation(org.id, 'verified', orgNotes[org.id]);
                              setBusyId(null);
                              notify(r.error, `${org.name} approved and notified.`);
                            }}
                            className="btn-secondary !px-3 !py-1.5 !text-xs"
                          >
                            {isBusy ? 'Processing...' : 'Approve'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyId(org.id);
                              const r = await adminVerifyOrganisation(
                                org.id,
                                'info_requested',
                                orgNotes[org.id] || 'Please provide valid FSSAI / NGO registration proof.'
                              );
                              setBusyId(null);
                              notify(r.error, `Requested additional info from ${org.name}.`);
                            }}
                            className="btn-outline !px-3 !py-1.5 !text-xs"
                          >
                            Request Info
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || isRejected}
                            onClick={async () => {
                              setBusyId(org.id);
                              const r = await adminVerifyOrganisation(org.id, 'rejected', orgNotes[org.id]);
                              setBusyId(null);
                              notify(r.error, `${org.name} rejected.`);
                            }}
                            className="btn-outline !px-3 !py-1.5 !text-xs text-rose-600"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {section === 'donations' && (() => {
            const q = donSearch.trim().toLowerCase();
            const filteredDonations = donations.filter((d) => {
              if (donStatusFilter !== 'all' && d.status !== donStatusFilter) return false;
              if (donDateFilter) {
                const createdDate = new Date(d.created_at).toISOString().slice(0, 10);
                if (createdDate !== donDateFilter) return false;
              }
              if (q) {
                const hay = `${d.food_name} ${d.donor_name || ''} ${d.city}`.toLowerCase();
                if (!hay.includes(q)) return false;
              }
              return true;
            });

            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold tracking-tight uppercase">Manage All Donations</h2>
                    <p className="text-xs text-[#143D2B] dark:text-[#DCE7DF]">
                      Showing {filteredDonations.length} of {donations.length} platform donations across all users.
                    </p>
                  </div>
                  <Link to="/donate" className="btn-primary !py-1.5 !px-3 !text-xs">+ Create Donation</Link>
                </div>

                <div className="foodloop-card p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="search"
                    value={donSearch}
                    onChange={(e) => setDonSearch(e.target.value)}
                    placeholder="Search by donor name, food, or city..."
                    className="input-field !py-1.5 !text-xs"
                  />
                  <select
                    aria-label="Filter donations by status"
                    value={donStatusFilter}
                    onChange={(e) => setDonStatusFilter(e.target.value)}
                    className="input-field !py-1.5 !text-xs"
                  >
                    <option value="all">All Statuses</option>
                    <option value="available">Available</option>
                    <option value="pending_verification">Pending Verification</option>
                    <option value="requested">Requested</option>
                    <option value="accepted">Accepted</option>
                    <option value="picked_up">Picked Up</option>
                    <option value="delivered">Delivered</option>
                    <option value="expired">Expired</option>
                    <option value="rejected">Rejected</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  <input
                    type="date"
                    aria-label="Filter donations by date"
                    value={donDateFilter}
                    onChange={(e) => setDonDateFilter(e.target.value)}
                    className="input-field !py-1.5 !text-xs"
                  />
                </div>

                {filteredDonations.length === 0 ? (
                  <div className="foodloop-card p-8 text-center text-sm text-[#143D2B] dark:text-[#DCE7DF]">
                    No donations match the current filters.
                  </div>
                ) : (
                  filteredDonations.map((d) => (
                    <div key={d.id} className="foodloop-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link to={`/food/${d.id}`} className="font-bold hover:text-[#C65D32] truncate">
                            {d.food_name}
                          </Link>
                          <StatusBadge status={d.status} />
                        </div>
                        <p className="text-xs text-[#20251F] dark:text-[#FBF8F3]/75">
                          Donor: <strong className="text-[#20251F] dark:text-[#FBF8F3]">{d.donor_name || d.donor_id}</strong> • {d.servings} servings ({d.quantity_kg} kg) • {d.city} •{' '}
                          {new Date(d.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </p>
                        {d.safety_notes && (
                          <p className="text-xs font-semibold text-[#143D2B] dark:text-[#DCE7DF]">Safety Flag: {d.safety_notes}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 shrink-0">
                        <Link to={`/food/${d.id}`} className="btn-outline !px-3 !py-1.5 !text-xs">
                          Details
                        </Link>
                        {d.status === 'pending_verification' && (
                          <>
                            <button
                              type="button"
                              onClick={async () => notify((await adminUpdateDonationStatus(d.id, 'available', 'Approved by Super Admin')).error, 'Donation approved.')}
                              className="btn-secondary !px-3 !py-1.5 !text-xs"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                            </button>
                            <button
                              type="button"
                              onClick={async () => notify((await adminUpdateDonationStatus(d.id, 'rejected', 'Rejected by Super Admin')).error, 'Donation rejected.')}
                              className="btn-outline !px-3 !py-1.5 !text-xs text-rose-400"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDonation(d)}
                          className="btn-outline !px-3 !py-1.5 !text-xs text-rose-400 border-rose-500/30 hover:bg-rose-950/40"
                          title="Delete donation as Super Admin"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}

                {confirmDeleteDonation && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
                    <div className="foodloop-card w-full max-w-md p-6 space-y-4">
                      <h3 className="text-lg font-extrabold text-[#20251F] dark:text-[#FBF8F3]">Delete Donation as Super Admin?</h3>
                      <p className="text-xs text-[#20251F] dark:text-[#FBF8F3]/80 leading-relaxed">
                        You are about to permanently delete <strong>{confirmDeleteDonation.food_name}</strong> (status:{' '}
                        <strong className="uppercase">{confirmDeleteDonation.status}</strong>, donor:{' '}
                        <strong>{confirmDeleteDonation.donor_name || confirmDeleteDonation.donor_id}</strong>).
                        {['accepted', 'picked_up', 'delivered'].includes(confirmDeleteDonation.status) &&
                          ' Linked requests and delivery tasks will be safely closed/removed and stakeholders notified, while an audit log record is preserved.'}
                      </p>
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setConfirmDeleteDonation(null)} className="btn-outline !text-xs">
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busyId === confirmDeleteDonation.id}
                          onClick={async () => {
                            const id = confirmDeleteDonation.id;
                            setBusyId(id);
                            const res = await deleteDonation(id);
                            setBusyId(null);
                            setConfirmDeleteDonation(null);
                            notify(res.error, 'Donation deleted and audit log saved.');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {busyId === confirmDeleteDonation.id ? 'Deleting...' : 'Confirm Delete'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {section === 'food_requests' && (
            <div className="space-y-3">
              <h2 className="text-lg font-bold">All Food Requests</h2>
              {requests.length === 0 ? (
                <div className="foodloop-card p-6 text-sm text-[#525E55] dark:text-[#AAB5AD]">No food requests yet.</div>
              ) : (
                requests.map((r) => {
                  const isBusy = busyId === r.id;
                  const methodVal = reqMethodMap[r.id] || r.delivery_method || 'volunteer_delivery';
                  return (
                    <div key={r.id} className="foodloop-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-sm">{r.donation_food_name || r.donation_id}</div>
                        <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                          By <strong>{r.requester_name || 'Requester'}</strong> • {r.servings_requested} servings • {r.pickup_notes}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#FFFCF6] dark:bg-[#1F2421] dark:bg-[#2A312D] px-3 py-1 text-xs font-bold uppercase">
                          {r.status}
                        </span>
                        {r.status === 'pending' && (
                          <>
                            <select
                              aria-label="Delivery method"
                              value={methodVal}
                              onChange={(e) =>
                                setReqMethodMap((p) => ({ ...p, [r.id]: e.target.value as DeliveryMethod }))
                              }
                              className="input-field !py-1 !px-2 !text-xs !w-40"
                            >
                              <option value="volunteer_delivery">Volunteer Delivery</option>
                              <option value="ngo_collection">NGO Collection</option>
                              <option value="self_pickup">Self Pickup</option>
                              <option value="donor_delivery">Donor Delivery</option>
                            </select>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setBusyId(r.id);
                                const res = await updateRequestStatus(r.id, 'accepted', methodVal);
                                setBusyId(null);
                                notify(res.error, 'Request accepted! Workflow & notifications updated.');
                              }}
                              className="btn-secondary !px-3 !py-1.5 !text-xs"
                            >
                              {isBusy ? 'Processing...' : 'Accept'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setBusyId(r.id);
                                const res = await updateRequestStatus(r.id, 'rejected');
                                setBusyId(null);
                                notify(res.error, 'Request declined.');
                              }}
                              className="btn-outline !px-3 !py-1.5 !text-xs text-rose-600"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {section === 'volunteers' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold">Registered Volunteers ({volunteers.length})</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {volunteers.map((v) => (
                  <div key={v.id} className="foodloop-card p-4 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-sm">{v.full_name}</div>
                      <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">{v.city} • {v.phone}</div>
                    </div>
                    <span className="font-extrabold text-xs text-[#143D2B] dark:text-[#DCE7DF]">{v.reward_points} pts</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'deliveries' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold">All Rescue Deliveries &amp; ETA Timelines</h2>
              {tasks.length === 0 ? (
                <div className="foodloop-card p-6 text-sm text-[#525E55] dark:text-[#AAB5AD]">No volunteer deliveries yet.</div>
              ) : (
                tasks.map((tk) => (
                  <div key={tk.id} className="foodloop-card p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold">{tk.food_name} ({tk.servings} servings)</div>
                        <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                          Volunteer: {tk.volunteer_name || 'Waiting for Volunteer'} • {tk.pickup_address} → {tk.delivery_address}
                        </div>
                      </div>
                      {tk.status === 'open' && (
                        <button
                          type="button"
                          onClick={async () => notify((await claimVolunteerTask(tk.id)).error, 'Assigned to Super Admin.')}
                          className="btn-primary !py-1.5 !px-3 !text-xs"
                        >
                          Accept Task Myself
                        </button>
                      )}
                    </div>
                    <DeliveryTimeline task={tk} />
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'complaints' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold">Complaints &amp; Safety Reports</h2>
              {complaints.length === 0 ? (
                <div className="foodloop-card p-6 text-sm text-[#525E55] dark:text-[#AAB5AD]">No complaints reported.</div>
              ) : (
                complaints.map((c) => (
                  <div key={c.id} className="foodloop-card p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="font-bold">{c.subject}</div>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold uppercase text-amber-800">{c.status}</span>
                    </div>
                    <p className="text-xs text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">{c.description}</p>
                    {c.status === 'open' && (
                      <div className="flex gap-2">
                        <button type="button" onClick={async () => notify((await adminResolveComplaint(c.id, 'resolved', 'Resolved by Super Admin')).error, 'Resolved.')} className="btn-secondary !px-3 !py-1.5 !text-xs">Resolve</button>
                        <button type="button" onClick={async () => notify((await adminResolveComplaint(c.id, 'dismissed', 'Dismissed')).error, 'Dismissed.')} className="btn-outline !px-3 !py-1.5 !text-xs">Dismiss</button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'rewards' && (
            <div className="foodloop-card p-6 space-y-4 max-w-xl">
              <h2 className="text-lg font-bold">Award Verified Milestone Points</h2>
              <select value={bonusUserId} onChange={(e) => setBonusUserId(e.target.value)} className="input-field">
                <option value="">Select user...</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.full_name} ({t(`role.${u.role}`)})</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <input type="number" min={5} max={1000} value={bonusPoints} onChange={(e) => setBonusPoints(Number(e.target.value))} className="input-field" />
                <input type="text" value={bonusReason} onChange={(e) => setBonusReason(e.target.value)} className="input-field" placeholder="Reason" />
              </div>
              <button
                type="button"
                disabled={!bonusUserId}
                onClick={async () => notify((await adminAwardBonusPoints(bonusUserId, bonusPoints, bonusReason)).error, 'Bonus points awarded!')}
                className="btn-primary"
              >
                Award Points
              </button>
            </div>
          )}

          {section === 'certificates' && (
            <div className="space-y-6">
              <div className="foodloop-card p-6 space-y-4 max-w-2xl">
                <h2 className="text-lg font-bold">Issue Verified Gratitude Certificate</h2>
                <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                  Values are populated directly from the selected verified donation record (2.5 kg CO₂e prevented per kg rescued food).
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Recipient User</label>
                    <select value={certUserId} onChange={(e) => setCertUserId(e.target.value)} className="input-field">
                      <option value="">Select user...</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>{u.full_name} ({t(`role.${u.role}`)})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Certificate Template</label>
                    <select value={certTemplate} onChange={(e) => setCertTemplate(e.target.value as 'donor' | 'volunteer' | 'ngo')} className="input-field">
                      <option value="donor">Donor Certificate</option>
                      <option value="volunteer">Volunteer Certificate</option>
                      <option value="ngo">NGO Partner Certificate</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Verified Donation Record</label>
                  <select value={certDonationId} onChange={(e) => setCertDonationId(e.target.value)} className="input-field">
                    <option value="">Select verified donation...</option>
                    {verifiedDonations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.food_name} — {d.servings} meals ({d.quantity_kg} kg) [{d.status}]
                      </option>
                    ))}
                  </select>
                </div>

                {selectedCertDonation && (
                  <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#143D2B] dark:bg-[#143D2B]/25 p-3.5 text-center text-xs">
                    <div>
                      <div className="font-extrabold text-base text-[#143D2B] dark:text-[#DCE7DF]">{selectedCertDonation.servings}</div>
                      <div className="text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">Verified Meals Rescued</div>
                    </div>
                    <div>
                      <div className="font-extrabold text-base text-[#20251F] dark:text-[#FBF8F3]">{selectedCertDonation.quantity_kg} kg</div>
                      <div className="text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">Verified Food Saved</div>
                    </div>
                    <div>
                      <div className="font-extrabold text-base text-[#C65D32]">
                        {(Number(selectedCertDonation.quantity_kg) * 2.5).toFixed(1)} kg
                      </div>
                      <div className="text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">Est. CO₂e Prevented</div>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!certUserId || !selectedCertDonation}
                  onClick={async () => {
                    if (!selectedCertDonation) return;
                    const res = await adminCreateCertificate(
                      certUserId,
                      selectedCertDonation.id,
                      selectedCertDonation.servings,
                      Number(selectedCertDonation.quantity_kg),
                      certTemplate
                    );
                    notify(res.error, 'Verified certificate issued!');
                  }}
                  className="btn-primary"
                >
                  Issue Verified Certificate
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {certificates.map((c) => (
                  <div key={c.id} className="foodloop-card p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-bold text-[#C65D32]">{c.certificate_number}</span>
                      <span className="text-[10px] font-bold uppercase text-[#143D2B] dark:text-[#DCE7DF]">
                        {c.recipient_role_template || 'donor'}
                      </span>
                    </div>
                    <div className="font-bold text-sm">{c.recipient_name} — {c.food_name}</div>
                    <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                      {c.servings} meals • {c.quantity_kg} kg • {(Number(c.quantity_kg) * 2.5).toFixed(1)} kg CO₂e
                    </div>
                    <button type="button" onClick={() => downloadDonationCertificate(c)} className="btn-outline !text-xs">
                      <FileText className="w-3.5 h-3.5" /> Download / Print A4 PDF
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'analytics' && (
            <div className="foodloop-card p-6 space-y-5">
              <h2 className="text-lg font-bold">Genuine Platform Analytics (Live Supabase Records)</h2>
              <div className="space-y-3">
                {(['cooked_meals', 'rice_and_grains', 'bakery_products', 'fruits', 'vegetables', 'packaged_food'] as const).map((cat) => {
                  const count = donations.filter((d) => d.category === cat).length;
                  const pct = donations.length ? Math.round((count / donations.length) * 100) : 0;
                  return (
                    <div key={cat} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span>{t(`cat.${cat}`)}</span>
                        <span>{count} ({pct}%)</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[#FFFCF6] dark:bg-[#1F2421] dark:bg-[#2A312D] overflow-hidden">
                        <div className="h-full bg-[#143D2B] rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {section === 'community' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">Community Moderation</h2>
                <Link to="/community" className="btn-primary !py-1.5 !px-3 !text-xs">Open Community Feed</Link>
              </div>
              {communityPosts.map((p) => (
                <div key={p.id} className="foodloop-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm">{p.title}</div>
                    <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                      {p.author_name} • {p.category} {p.is_pinned ? '• Pinned' : ''} {p.is_hidden ? '• Hidden' : ''}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => adminModeratePost(p.id, { is_pinned: !p.is_pinned })} className="btn-outline !px-2.5 !py-1 !text-xs">
                      {p.is_pinned ? 'Unpin' : 'Pin'}
                    </button>
                    <button type="button" onClick={() => adminModeratePost(p.id, { is_hidden: !p.is_hidden })} className="btn-outline !px-2.5 !py-1 !text-xs">
                      {p.is_hidden ? 'Show' : 'Hide'}
                    </button>
                    <button type="button" onClick={() => adminModeratePost(p.id, { delete: true })} className="btn-outline !px-2.5 !py-1 !text-xs text-rose-600">
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {section === 'settings' && (
            <div className="foodloop-card p-6 space-y-4 max-w-xl">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">Platform Governance Settings</h2>
                {platformSettings.updated_at && (
                  <span className="text-[11px] text-[#626E64] dark:text-[#96A299]">
                    Updated: {new Date(platformSettings.updated_at).toLocaleString('en-IN')}
                  </span>
                )}
              </div>

              <div className="space-y-3 text-sm">
                <label className="flex items-center gap-2.5 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.require_restaurant_approval}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, require_restaurant_approval: e.target.checked }))}
                    className="accent-[#C65D32]"
                  />
                  <span>Require Super Admin approval for Restaurants</span>
                </label>
                <label className="flex items-center gap-2.5 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.require_hotel_approval}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, require_hotel_approval: e.target.checked }))}
                    className="accent-[#C65D32]"
                  />
                  <span>Require Super Admin approval for Hotels</span>
                </label>
                <label className="flex items-center gap-2.5 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.require_ngo_approval}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, require_ngo_approval: e.target.checked }))}
                    className="accent-[#C65D32]"
                  />
                  <span>Require Super Admin approval for NGOs</span>
                </label>
                <label className="flex items-center gap-2.5 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.community_enabled}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, community_enabled: e.target.checked }))}
                    className="accent-[#143D2B]"
                  />
                  <span>Enable FoodLoop Community stories &amp; comments</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Bulk donation auto-flag threshold (servings)</label>
                <input
                  type="number"
                  min={25}
                  max={5000}
                  value={settingsForm.auto_flag_servings_threshold}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, auto_flag_servings_threshold: Math.max(25, Number(e.target.value) || 400) }))
                  }
                  className="input-field"
                />
                <p className="text-[11px] text-[#525E55] dark:text-[#AAB5AD] mt-1">
                  Donations at or above this servings count are safely flagged for Pending Verification rather than rejected.
                </p>
              </div>

              <button
                type="button"
                onClick={async () => notify((await adminUpdatePlatformSettings(settingsForm)).error, 'Platform governance settings saved.')}
                className="btn-primary"
              >
                Save Platform Settings
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
