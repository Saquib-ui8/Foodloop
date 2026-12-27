import React, { useState } from 'react';
import { AlertTriangle, Clock, Eye, MapPin, ShieldAlert, Utensils } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Donation } from '../types';
import { StatusBadge } from './StatusBadge';
import { isDonationExpired } from '../utils/foodSafety';
import { FoodDetailModal } from './FoodDetailModal';

interface DonationCardProps {
  donation: Donation;
}

export const DonationCard: React.FC<DonationCardProps> = ({ donation }) => {
  const { t, currentUser, effectiveRole, isOrgApproved, requests } = useApp();
  const [detailOpen, setDetailOpen] = useState(false);

  const expired = isDonationExpired(donation.best_before);
  const alreadyRequested = Boolean(
    currentUser &&
      requests.some(
        (r) => r.donation_id === donation.id && r.requester_id === currentUser.id && r.status !== 'cancelled'
      )
  );
  const canRequestRole =
    !currentUser || effectiveRole === 'ngo' || effectiveRole === 'recipient' || currentUser.role === 'admin';
  const canRequest =
    donation.status === 'available' &&
    !expired &&
    canRequestRole &&
    (!currentUser || isOrgApproved) &&
    donation.donor_id !== currentUser?.id;

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <>
      <article
        onClick={() => setDetailOpen(true)}
        className="group relative flex flex-col overflow-hidden rounded-3xl border border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] bg-[#FFFFFF] dark:bg-[#1F2421] shadow-[0_10px_30px_-14px_rgba(20,61,43,0.12)] transition-all duration-300 hover:-translate-y-1.5 hover:border-[#C65D32]/50 hover:shadow-[0_24px_48px_-16px_rgba(20,61,43,0.22)] cursor-pointer"
      >
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#FFFCF6] dark:bg-[#1F2421] dark:bg-[#2A312D]">
          <img
            src={donation.photo_url}
            alt={donation.food_name}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            loading="lazy"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#141715]/70 via-[#141715]/20 to-transparent" />
          <div className="absolute top-3 start-3 flex flex-wrap gap-1.5">
            <StatusBadge status={expired && donation.status === 'available' ? 'expired' : donation.status} />
            {donation.is_sample && (
              <span className="rounded-full bg-[#141715]/80 px-2.5 py-0.5 text-[10px] font-semibold text-[#20251F] dark:text-[#FBF8F3] backdrop-blur-sm">
                Sample Data
              </span>
            )}
          </div>
          <div className="absolute bottom-3 start-3 end-3 flex items-end justify-between gap-2">
            <span className="rounded-full bg-[#FBF8F3]/95 dark:bg-[#141715]/90 px-3 py-1 text-[11px] font-extrabold text-[#143D2B] dark:text-[#DCE7DF] shadow-sm">
              {t(`cat.${donation.category}`)}
            </span>
<span className="rounded-full bg-[#141715]/85 px-3 py-1 text-xs font-extrabold text-[#FBF8F3] shadow-sm backdrop-blur-sm">
              {donation.servings} {t('market.servings')} • {donation.quantity_kg} kg
            </span>
          </div>
        </div>

        <div className="flex flex-1 flex-col p-5 space-y-3.5">
          <div className="space-y-1">
            <h3 className="text-lg font-extrabold tracking-tight text-[#20251F] dark:text-[#FBF8F3] line-clamp-1 group-hover:text-[#C65D32] transition-colors">
              {donation.food_name}
            </h3>
            <p className="text-xs font-medium text-[#5A645B] dark:text-neutral-400 dark:text-neutral-400">
              By <span className="text-[#143D2B] dark:text-[#DCE7DF] font-semibold">{donation.donor_name || 'Verified Donor'}</span>
            </p>
          </div>

          <p className="text-xs leading-relaxed text-[#20251F] dark:text-[#FBF8F3]/80 dark:text-neutral-300 line-clamp-2">
            {donation.description}
          </p>

          <div className="grid grid-cols-1 gap-2 rounded-2xl bg-[#FBF8F3] dark:bg-[#181C19] border border-[#2F3732]/80 dark:border-[#2F3732] p-3 text-xs text-[#20251F] dark:text-[#FBF8F3] dark:text-neutral-300">
            <div className="flex items-start gap-2">
              <MapPin className="w-3.5 h-3.5 text-[#C65D32] shrink-0 mt-0.5" />
              <span className="line-clamp-1 font-medium">{donation.pickup_address || donation.city}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-600 dark:text-neutral-400 pt-1 border-t border-[#2F3732]/70 dark:border-[#2F3732]">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Utensils className="w-3 h-3 text-[#143D2B] dark:text-[#DCE7DF] shrink-0" />
                {formatTime(donation.prepared_at)}
              </span>
              <span className="inline-flex items-center gap-1.5 shrink-0 font-semibold text-[#C65D32]">
                <Clock className="w-3 h-3 shrink-0" />
                {formatTime(donation.best_before)}
              </span>
            </div>
          </div>

          {donation.allergens.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="line-clamp-1">Allergens: {donation.allergens.join(', ')}</span>
            </div>
          )}

          {donation.safety_flagged && (
            <div className="flex items-center gap-1.5 rounded-xl bg-[#EEE7DC] dark:bg-[#1B221E] dark:bg-[#C65D32]/15 px-3 py-1.5 text-[11px] font-medium text-[#A84A24] dark:text-[#1B221E]">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>Pending admin safety verification</span>
            </div>
          )}

          <div className="mt-auto pt-2 flex items-center gap-2">
            {alreadyRequested ? (
              <button type="button" className="btn-outline w-full !rounded-xl !text-xs">
                {t('market.requested')}
              </button>
            ) : canRequest ? (
              <button type="button" className="btn-primary flex-1 !rounded-xl !text-xs">
                {t('market.requestBtn')}
              </button>
            ) : (
              <button type="button" className="btn-outline flex-1 !rounded-xl !text-xs">
                <Eye className="w-3.5 h-3.5" /> View Details
              </button>
            )}
          </div>
        </div>
      </article>

      {detailOpen && <FoodDetailModal donation={donation} onClose={() => setDetailOpen(false)} />}
    </>
  );
};
