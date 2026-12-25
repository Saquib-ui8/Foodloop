import React from 'react';
import { useApp } from '../context/AppContext';
import type { DonationStatus } from '../types';

const STATUS_STYLES: Record<DonationStatus, string> = {
  draft: 'bg-slate-100 text-[#3D4A40] dark:text-[#C8D1CA] dark:bg-slate-800 dark:text-slate-300',
  pending_verification: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  available: 'bg-[#ECFDF5] text-[#059669] dark:bg-emerald-950/70 dark:text-emerald-300',
  requested: 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300',
  accepted: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300',
  picked_up: 'bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300',
  delivered: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
  expired: 'bg-slate-200 text-[#143D2B] dark:text-[#DCE7DF] dark:bg-slate-800 dark:text-[#96A299]',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300',
  cancelled: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
};

export const StatusBadge: React.FC<{ status: DonationStatus }> = ({ status }) => {
  const { t } = useApp();
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${STATUS_STYLES[status]}`}
    >
      {t(`status.${status}`)}
    </span>
  );
};
