import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Clock,
  Flag,
  MapPin,
  ShieldCheck,
  Thermometer,
  User,
  Utensils,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { DeliveryMethod, Donation } from '../types';
import { StatusBadge } from './StatusBadge';
import { isDonationExpired } from '../utils/foodSafety';
import { DeliveryTimeline } from './DeliveryTimeline';
import { LocationPicker, type PickedCoords } from './LocationPicker';

interface FoodDetailModalProps {
  donation: Donation;
  onClose: () => void;
}

export const FoodDetailModal: React.FC<FoodDetailModalProps> = ({ donation, onClose }) => {
  const { t, currentUser, effectiveRole, isOrgApproved, requests, tasks, requestFood, submitComplaint } = useApp();

  const [servingsInput, setServingsInput] = useState(String(Math.min(25, donation.servings)));
  const [notes, setNotes] = useState('');
  const [deliveryCoords, setDeliveryCoords] = useState<PickedCoords | null>(null);
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>(
    effectiveRole === 'ngo' ? 'ngo_collection' : 'volunteer_delivery'
  );
  const [submitting, setSubmitting] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportSubject, setReportSubject] = useState('');
  const [reportDesc, setReportDesc] = useState('');

  const expired = isDonationExpired(donation.best_before);
  const alreadyRequested = Boolean(
    currentUser &&
      requests.some(
        (r) => r.donation_id === donation.id && r.requester_id === currentUser.id && r.status !== 'cancelled'
      )
  );
  const canRequestRole = effectiveRole === 'ngo' || effectiveRole === 'recipient' || currentUser?.role === 'admin';
  const canRequest =
    donation.status === 'available' &&
    !expired &&
    canRequestRole &&
    isOrgApproved &&
    donation.donor_id !== currentUser?.id;

  const relatedTask = tasks.find((tk) => tk.donation_id === donation.id);

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || alreadyRequested) return;
    const parsedServings = Number(servingsInput.trim());
    if (!servingsInput.trim() || !Number.isInteger(parsedServings) || parsedServings < 1) {
      setFeedback({ type: 'err', msg: `Please enter a valid number of servings between 1 and ${donation.servings}.` });
      return;
    }
    if (parsedServings > donation.servings) {
      setFeedback({ type: 'err', msg: `Maximum available servings for this donation is ${donation.servings}.` });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    const res = await requestFood(donation.id, parsedServings, notes, deliveryMethod, deliveryCoords);
    setSubmitting(false);
    if (res.error) {
      setFeedback({ type: 'err', msg: res.error });
    } else {
      setJustSubmitted(true);
      setFeedback({ type: 'ok', msg: 'Rescue request submitted! The donor has been notified.' });
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await submitComplaint({
      target_type: 'donation',
      target_id: donation.id,
      subject: reportSubject,
      description: reportDesc,
    });
    if (!res.error) {
      setReportOpen(false);
      setFeedback({ type: 'ok', msg: 'Safety report submitted to Super Admin review.' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`detail-title-${donation.id}`}
    >
      <div className="foodloop-card w-full max-w-3xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="relative h-56 sm:h-64 w-full shrink-0 bg-[#FFFCF6] dark:bg-[#1F2421] dark:bg-[#2A312D]">
          <img src={donation.photo_url} alt={donation.food_name} className="h-full w-full object-cover" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close food details"
            className="absolute top-3 end-3 rounded-full bg-white/95 dark:bg-slate-900/95 p-2 text-[#143D2B] dark:text-[#DCE7DF] dark:text-[#1F2421] shadow-lg hover:scale-105 transition-transform cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="absolute bottom-3 start-3 flex flex-wrap gap-2">
            <StatusBadge status={expired && donation.status === 'available' ? 'expired' : donation.status} />
            <span className="rounded-full bg-slate-900/80 px-3 py-0.5 text-xs font-bold text-white backdrop-blur-sm">
              {t(`cat.${donation.category}`)}
            </span>
          </div>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <h2 id={`detail-title-${donation.id}`} className="text-2xl font-extrabold text-[#20251F] dark:text-[#FBF8F3]">
                {donation.food_name}
              </h2>
              <p className="text-sm text-[#525E55] dark:text-[#AAB5AD] flex items-center gap-1.5 mt-1">
                <User className="w-4 h-4 text-[#C65D32]" />
                <span>
                  Donated by <strong>{donation.donor_name || 'Verified Donor'}</strong>
                  {donation.donor_role ? ` (${t(`role.${donation.donor_role}`)})` : ''}
                </span>
              </p>
            </div>
            <div className="rounded-2xl bg-[#143D2B] dark:bg-[#143D2B]/35 px-4 py-2 text-center shrink-0">
             <div className="text-lg font-extrabold text-[#FBF8F3]">{donation.servings} {t('market.servings')}</div>
              <div className="text-xs font-semibold text-[#DCE7DF]">
                {donation.quantity_kg} kg • {donation.quantity_label}
              </div>
            </div>
          </div>

          <p className="text-sm text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300 leading-relaxed">{donation.description}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
  <div className="rounded-xl bg-[#FBF8F3] dark:bg-[#2A312D]/60 border border-[#DCE7DF] dark:border-transparent p-3.5 space-y-1.5">
    <div className="font-bold text-[#20251F] dark:text-[#FBF8F3] flex items-center gap-1.5">
      <MapPin className="w-4 h-4 text-[#C65D32]" /> Pickup Location
    </div>
    <p className="text-[#3D4A40] dark:text-[#C8D1CA]">{donation.pickup_address}</p>
    <p className="font-semibold text-[#525E55] dark:text-[#AAB5AD]">{donation.city}</p>
  </div>

  <div className="rounded-xl bg-[#FBF8F3] dark:bg-[#2A312D]/60 border border-[#DCE7DF] dark:border-transparent p-3.5 space-y-1.5">
    <div className="font-bold text-[#20251F] dark:text-[#FBF8F3] flex items-center gap-1.5">
      <Clock className="w-4 h-4 text-amber-500" /> Freshness &amp; Storage
    </div>
    <p className="text-[#3D4A40] dark:text-[#C8D1CA]">Prepared: {formatDate(donation.prepared_at)}</p>
    <p className="text-[#143D2B] dark:text-[#DCE7DF] font-bold">
      Best Before: {formatDate(donation.best_before)}
    </p>
    <p className="text-[#525E55] dark:text-[#AAB5AD] flex items-center gap-1">
      <Thermometer className="w-3.5 h-3.5 text-[#143D2B] dark:text-[#DCE7DF]" />
      Storage: {donation.storage_condition.replace(/_/g, ' ')}
    </p>
  </div>
</div>

          {(donation.dietary_tags.length > 0 || donation.allergens.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {donation.dietary_tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full bg-[#143D2B] dark:bg-[#143D2B]/40 px-3 py-1 text-xs font-bold text-[#DCE7DF]"
                >
                  <Utensils className="w-3 h-3" /> {tag}
                </span>
              ))}
              {donation.allergens.map((alg) => (
                <span
                  key={alg}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/60 px-3 py-1 text-xs font-bold text-amber-800 dark:text-amber-200"
                >
                  <AlertTriangle className="w-3 h-3" /> Allergen: {alg}
                </span>
              ))}
            </div>
          )}

          {donation.hygiene_confirmed && (
            <div className="flex items-center gap-2 text-xs font-semibold text-[#143D2B] dark:text-[#DCE7DF]">
              <ShieldCheck className="w-4 h-4" /> Donor confirmed hygienic preparation &amp; clean packaging.
            </div>
          )}

          {relatedTask && <DeliveryTimeline task={relatedTask} />}

          {/* Action Section (mutually exclusive states — never shows both success & duplicate warning) */}
          {!currentUser ? (
            <div className="rounded-2xl bg-[#FBF8F3] dark:bg-slate-800/70 p-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">
                Sign in as an approved NGO or Food Recipient to request this food.
              </span>
              <Link to="/login" className="btn-primary !py-2 !text-xs">{t('nav.login')}</Link>
            </div>
          ) : !isOrgApproved ? (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 p-4 text-xs font-semibold text-amber-800 dark:text-amber-200">
              {t('org.pendingBanner')}
            </div>
          ) : justSubmitted ? null : alreadyRequested ? (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 p-4 text-xs font-bold text-amber-800 dark:text-amber-200">
              You have already requested this donation. Track status in your Dashboard.
            </div>
          ) : canRequest ? (
            <form onSubmit={handleRequest} className="rounded-2xl border border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] p-4 space-y-3">
              <div className="text-sm font-bold">Request Food Rescue</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Servings Needed (Max {donation.servings})</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={servingsInput}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^\d]/g, '');
                      setServingsInput(raw.replace(/^0+(?=\d)/, ''));
                    }}
                    placeholder={`1 – ${donation.servings}`}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Preferred Delivery Method</label>
                  <select
                    value={deliveryMethod}
                    onChange={(e) => setDeliveryMethod(e.target.value as DeliveryMethod)}
                    className="input-field"
                  >
                    <option value="volunteer_delivery">Volunteer Delivery</option>
                    <option value="ngo_collection">NGO Collection</option>
                    <option value="self_pickup">Self Pickup</option>
                    <option value="donor_delivery">Donor Delivery</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Delivery Address / Pickup Notes</label>
                <input
                  type="text"
                  required
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Shelter address, contact time, or pickup details"
                  className="input-field"
                />
              </div>
              {deliveryMethod === 'volunteer_delivery' && (
                <LocationPicker
                  label="Pin Exact Delivery Location (Optional for accurate ETA)"
                  initialQuery={notes}
                  value={deliveryCoords}
                  onChange={setDeliveryCoords}
                />
              )}
              <button type="submit" disabled={submitting} className="btn-primary w-full">
                {submitting ? t('common.loading') : t('market.requestBtn')}
              </button>
            </form>
          ) : null}

          {feedback && (
            <div
              className={`rounded-xl p-3 text-xs font-bold ${
                feedback.type === 'ok'
                  ? 'bg-[#143D2B] text-[#DCE7DF]'
                  : 'bg-rose-50 text-rose-700 dark:bg-[#C65D32]/20 dark:text-[#1B221E]'
              }`}
            >
              {feedback.msg}
            </div>
          )}

          {currentUser && (
            <div className="pt-2 border-t border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] flex items-center justify-between">
              <button
                type="button"
                onClick={() => setReportOpen((v) => !v)}
                className="text-xs font-semibold text-[#626E64] dark:text-[#96A299] hover:text-rose-500 flex items-center gap-1 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" /> Report Safety Issue
              </button>
              <Link to={`/food/${donation.id}`} className="text-xs font-bold text-[#C65D32] hover:underline">
                Open Full Page View →
              </Link>
            </div>
          )}

          {reportOpen && (
            <form onSubmit={handleReport} className="rounded-xl bg-[#FBF8F3] dark:bg-[#2A312D]/60 p-4 space-y-2.5">
              <input
                type="text"
                required
                placeholder="Reason (e.g., Hygiene concern, incorrect expiry)"
                value={reportSubject}
                onChange={(e) => setReportSubject(e.target.value)}
                className="input-field"
              />
              <textarea
                rows={2}
                required
                placeholder="Details for Super Admin review..."
                value={reportDesc}
                onChange={(e) => setReportDesc(e.target.value)}
                className="input-field"
              />
              <button type="submit" className="btn-outline !text-xs text-rose-600">Submit Report</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
