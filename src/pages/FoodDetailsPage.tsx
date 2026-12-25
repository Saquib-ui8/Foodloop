import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Clock, MapPin, ShieldCheck, Thermometer, User, Utensils } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';
import { DeliveryTimeline } from '../components/DeliveryTimeline';
import { isDonationExpired } from '../utils/foodSafety';
import type { DeliveryMethod } from '../types';

export const FoodDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { t, donations, requests, tasks, currentUser, effectiveRole, isOrgApproved, requestFood } = useApp();

  const donation = donations.find((d) => d.id === id);
  const [servingsInput, setServingsInput] = useState(donation ? String(Math.min(25, donation.servings)) : '');
  const [notes, setNotes] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>(
    effectiveRole === 'ngo' ? 'ngo_collection' : 'volunteer_delivery'
  );
  const [submitting, setSubmitting] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  if (!donation) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <div className="foodloop-card p-8 space-y-4">
          <h1 className="text-2xl font-extrabold">Food Listing Not Found</h1>
          <p className="text-sm text-[#525E55] dark:text-[#AAB5AD]">This donation may have been removed or completed.</p>
          <Link to="/find-food" className="btn-primary inline-flex">Back to Available Food</Link>
        </div>
      </div>
    );
  }

  const expired = isDonationExpired(donation.best_before);
  const relatedTask = tasks.find((tk) => tk.donation_id === donation.id);
  const alreadyRequested = Boolean(
    currentUser &&
      requests.some(
        (r) => r.donation_id === donation.id && r.requester_id === currentUser.id && r.status !== 'cancelled'
      )
  );
  const canRequest =
    donation.status === 'available' &&
    !expired &&
    currentUser &&
    isOrgApproved &&
    (effectiveRole === 'ngo' || effectiveRole === 'recipient' || currentUser.role === 'admin') &&
    donation.donor_id !== currentUser.id;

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
    const res = await requestFood(donation.id, parsedServings, notes, deliveryMethod);
    setSubmitting(false);
    if (res.error) {
      setFeedback({ type: 'err', msg: res.error });
    } else {
      setJustSubmitted(true);
      setFeedback({ type: 'ok', msg: 'Rescue request submitted! Track progress in your Dashboard.' });
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <Link to="/find-food" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300 hover:text-[#C65D32]">
        <ArrowLeft className="w-4 h-4" /> Back to Food Marketplace
      </Link>

      <div className="foodloop-card overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 relative min-h-[280px] bg-[#FFFCF6] dark:bg-[#1F2421] dark:bg-[#2A312D]">
          <img src={donation.photo_url} alt={donation.food_name} className="h-full w-full object-cover" />
          <div className="absolute top-4 start-4 flex flex-wrap gap-2">
            <StatusBadge status={expired && donation.status === 'available' ? 'expired' : donation.status} />
          </div>
        </div>

        <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#C65D32]">
              {t(`cat.${donation.category}`)}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#20251F] dark:text-[#FBF8F3] mt-1">
              {donation.food_name}
            </h1>
            <p className="text-sm text-[#525E55] dark:text-[#AAB5AD] flex items-center gap-1.5 mt-1">
              <User className="w-4 h-4 text-[#C65D32]" />
              <span>
                {donation.donor_name || 'Verified Donor'}
                {donation.donor_role ? ` • ${t(`role.${donation.donor_role}`)}` : ''}
              </span>
            </p>
          </div>

          <p className="text-sm text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300 leading-relaxed">{donation.description}</p>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[#143D2B] dark:bg-[#143D2B]/30 p-3.5">
              <div className="text-[#525E55] dark:text-[#AAB5AD] font-semibold">Quantity</div>
              <div className="text-lg font-extrabold text-[#143D2B] dark:text-[#DCE7DF]">
                {donation.servings} {t('market.servings')} ({donation.quantity_kg} kg)
              </div>
              <div className="text-[11px] text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">{donation.quantity_label}</div>
            </div>
            <div className="rounded-xl bg-[#FBF8F3] dark:bg-slate-800/70 p-3.5">
              <div className="text-[#525E55] dark:text-[#AAB5AD] font-semibold flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-500" /> Expiry Info
              </div>
              <div className="text-sm font-extrabold text-[#20251F] dark:text-[#FBF8F3] mt-0.5">
                {formatDate(donation.best_before)}
              </div>
              <div className="text-[11px] text-[#525E55] dark:text-[#AAB5AD]">Prepared: {formatDate(donation.prepared_at)}</div>
            </div>
          </div>

          <div className="space-y-2 text-xs text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#C65D32] shrink-0 mt-0.5" />
              <span><strong>Pickup Address:</strong> {donation.pickup_address}, {donation.city}</span>
            </div>
            <div className="flex items-center gap-2">
              <Thermometer className="w-4 h-4 text-[#143D2B] dark:text-[#DCE7DF] shrink-0" />
              <span><strong>Storage:</strong> {donation.storage_condition.replace(/_/g, ' ')}</span>
            </div>
            {donation.hygiene_confirmed && (
              <div className="flex items-center gap-2 text-[#143D2B] dark:text-[#DCE7DF] font-semibold">
                <ShieldCheck className="w-4 h-4 shrink-0" /> Hygiene &amp; safe handling confirmed by donor.
              </div>
            )}
          </div>

          {(donation.dietary_tags.length > 0 || donation.allergens.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {donation.dietary_tags.map((tag) => (
                <span key={tag} className="rounded-full bg-[#143D2B] px-3 py-1 text-xs font-bold text-[#DCE7DF] inline-flex items-center gap-1">
                  <Utensils className="w-3 h-3" /> {tag}
                </span>
              ))}
              {donation.allergens.map((alg) => (
                <span key={alg} className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 inline-flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> {alg}
                </span>
              ))}
            </div>
          )}

          {relatedTask && <DeliveryTimeline task={relatedTask} />}

          {!currentUser ? (
            <div className="rounded-xl bg-[#1F2421]/70 dark:bg-[#2A312D]/70 p-4 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold">Sign in as an approved NGO or Recipient to request food.</span>
              <Link to="/login" className="btn-primary !py-2 !text-xs">{t('nav.login')}</Link>
            </div>
          ) : !isOrgApproved ? (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 p-4 text-xs font-semibold text-amber-800 dark:text-amber-200">
              {t('org.pendingBanner')}
            </div>
          ) : justSubmitted ? null : alreadyRequested ? (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 p-4 text-xs font-bold text-amber-800 dark:text-amber-200">
              You already submitted a request for this donation.
            </div>
          ) : canRequest ? (
            <form onSubmit={handleRequest} className="space-y-3 pt-2 border-t border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              <input
                type="text"
                required
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Delivery address / pickup notes..."
                className="input-field"
              />
              <button type="submit" disabled={submitting} className="btn-primary w-full">
                {submitting ? t('common.loading') : t('market.requestBtn')}
              </button>
            </form>
          ) : null}

          {feedback && (
            <div className={`rounded-xl p-3 text-xs font-bold ${feedback.type === 'ok' ? 'bg-[#143D2B] text-[#143D2B]' : 'bg-rose-50 text-rose-700'}`}>
              {feedback.msg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
