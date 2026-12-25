import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Info, Loader2, PackageCheck, Phone, RefreshCw, Truck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { supabase } from '../lib/supabase';
import type { VolunteerTask } from '../types';
import { DELIVERY_TIMELINE_STEPS, estimateDeliveryTime, getTimelineStepIndex } from '../utils/deliveryEta';

interface DeliveryTimelineProps {
  task: VolunteerTask;
  compact?: boolean;
}

interface RemoteEtaResult {
  available: boolean;
  distance_km?: number;
  base_duration_minutes?: number;
  estimated_minutes_min?: number;
  estimated_minutes_max?: number;
  estimated_arrival_at?: string;
  provider?: string;
  traffic_included?: boolean;
  ai_used?: boolean;
  note?: string;
}

export const DeliveryTimeline: React.FC<DeliveryTimelineProps> = ({ task, compact = false }) => {
  const { t, isLiveBackend, currentUser, users, donations, requests } = useApp();
  const [remoteEta, setRemoteEta] = useState<RemoteEtaResult | null>(null);
  const [loadingEta, setLoadingEta] = useState(false);
  const [etaError, setEtaError] = useState<string | null>(null);
  const [fetchNonce, setFetchNonce] = useState(0);

  const isActive = task.status !== 'delivered' && task.status !== 'cancelled';

  // FL-107 & FL-113: Fetch ETA once delivery is accepted (open) and refresh when volunteer_id/status changes.
  useEffect(() => {
    if (!isActive || !isLiveBackend || !supabase) return;
    let cancelled = false;

    const loadEta = async () => {
      setLoadingEta(true);
      setEtaError(null);
      try {
        const { data, error } = await supabase!.functions.invoke<RemoteEtaResult>('estimate-delivery-eta', {
          body: { taskId: task.id },
        });
        if (cancelled) return;
        if (error) {
          setEtaError('ETA service unavailable right now.');
          setRemoteEta(null);
        } else if (data) {
          setRemoteEta(data);
        }
      } catch {
        if (!cancelled) {
          setEtaError('Unable to reach ETA service.');
          setRemoteEta(null);
        }
      } finally {
        if (!cancelled) setLoadingEta(false);
      }
    };

    void loadEta();
    return () => {
      cancelled = true;
    };
  }, [task.id, task.status, task.volunteer_id, isActive, isLiveBackend, fetchNonce]);

  const effectiveTask =
    remoteEta?.available &&
    remoteEta.estimated_minutes_min != null &&
    remoteEta.estimated_minutes_max != null
      ? {
          ...task,
          distance_km: remoteEta.distance_km ?? task.distance_km,
          estimated_minutes_min: remoteEta.estimated_minutes_min,
          estimated_minutes_max: remoteEta.estimated_minutes_max,
          estimated_arrival_at: remoteEta.estimated_arrival_at ?? task.estimated_arrival_at,
        }
      : task;

  const eta = estimateDeliveryTime(effectiveTask);
  const currentStep = getTimelineStepIndex(task.status);

  // Contact Assigned Volunteer: strictly visible only after assignment AND only to donor, accepted recipient, or Super Admin
  const relatedDonation = donations.find((d) => d.id === task.donation_id);
  const acceptedReq = requests.find(
    (r) => r.donation_id === task.donation_id && (r.status === 'accepted' || r.status === 'fulfilled')
  );
  const isStakeholder = Boolean(
    currentUser &&
      (currentUser.role === 'admin' ||
        relatedDonation?.donor_id === currentUser.id ||
        acceptedReq?.requester_id === currentUser.id)
  );
  const assignedVolunteer =
    task.volunteer_id && task.status !== 'open' && task.status !== 'cancelled'
      ? users.find((u) => u.id === task.volunteer_id)
      : undefined;
  const volunteerPhone = assignedVolunteer?.phone?.trim() || '';
  const showVolunteerContact = Boolean(isStakeholder && task.volunteer_id && task.status !== 'open' && task.status !== 'cancelled');
  const statusNote = etaError
    ? etaError
    : remoteEta && !remoteEta.available && remoteEta.note
    ? remoteEta.note
    : remoteEta?.available && remoteEta.note
    ? `${remoteEta.note}${remoteEta.distance_km ? ` (${remoteEta.distance_km} km road distance)` : ''}`
    : eta.note;

  return (
    <div className="rounded-2xl border border-[#E8DFD2] dark:border-neutral-700/80 bg-[#FBF8F3]/70 dark:bg-[#1F2421] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#C65D32]/15 text-[#C65D32]">
            {loadingEta ? <Loader2 className="w-4 h-4 animate-spin" /> : <Clock className="w-4 h-4" />}
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#5A645B] dark:text-neutral-400 dark:text-neutral-400">
              {t('eta.title')}
            </div>
            <div className="text-sm font-extrabold text-[#20251F] dark:text-[#FBF8F3]">
              {loadingEta ? 'Calculating ETA…' : eta.badgeText}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {isActive && isLiveBackend && (
            <button
              type="button"
              onClick={() => setFetchNonce((n) => n + 1)}
              disabled={loadingEta}
              aria-label="Refresh ETA"
              className="p-1.5 rounded-lg border border-[#D8CCBC] dark:border-neutral-700 bg-white dark:bg-[#141715] text-[#141715] dark:text-[#FBF8F3] hover:border-[#C65D32] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingEta ? 'animate-spin' : ''}`} />
            </button>
          )}
          <span
            className={`rounded-full px-3 py-1 text-[11px] font-bold ${
              task.status === 'delivered'
                ? 'bg-[#E8DFD2] text-[#20251F] dark:text-[#FBF8F3] dark:bg-neutral-700 dark:text-[#FBF8F3]'
                : eta.available
                ? 'bg-[#C65D32]/15 text-[#C65D32]'
                : 'bg-[#E8DFD2]/70 text-neutral-600 dark:bg-neutral-700 dark:text-neutral-300'
            }`}
          >
            {remoteEta?.ai_used ? 'AI + OSRM Approx.' : eta.available ? 'Approximate Window' : 'Unavailable'}
          </span>
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-[#141715] px-3.5 py-2.5 text-xs space-y-1 border border-[#E8DFD2] dark:border-neutral-700">
        <div className="font-bold text-[#20251F] dark:text-[#FBF8F3]">{eta.arrivalWindowText}</div>
        <div className="text-[11px] text-[#5A645B] dark:text-neutral-400 dark:text-neutral-400 flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 shrink-0 text-[#C65D32]" />
          <span>{statusNote}</span>
        </div>
      </div>

      {showVolunteerContact && (
        <div className="rounded-xl bg-[#FFFCF6] dark:bg-[#1F2421] border border-[#E4DACE] dark:border-[#2F3732] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#20251F] dark:text-[#FBF8F3]">
          <div className="space-y-0.5 min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#143D2B] dark:text-[#DCE7DF]">
              Assigned Volunteer
            </div>
            <div className="font-bold truncate">
              {assignedVolunteer?.full_name || task.volunteer_name || 'FoodLoop Volunteer'}
              {volunteerPhone ? ` • ${volunteerPhone}` : ''}
            </div>
          </div>
          {volunteerPhone ? (
            <a
              href={`tel:${volunteerPhone.replace(/[^\d+]/g, '')}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C65D32] px-3 py-1.5 text-xs font-bold text-[#FBF8F3] hover:bg-[#D46E42] transition-colors shrink-0"
            >
              <Phone className="w-3.5 h-3.5" /> Call Volunteer
            </a>
          ) : (
            <span className="text-[11px] text-[#143D2B] dark:text-[#DCE7DF]">Phone not registered</span>
          )}
        </div>
      )}

      {!compact && (
        <div className="grid grid-cols-5 gap-1.5 pt-1">
          {DELIVERY_TIMELINE_STEPS.map((step, idx) => {
            const done = currentStep >= idx;
            const active = currentStep === idx;
            return (
              <div key={step.key} className="flex flex-col items-center text-center gap-1.5">
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold transition-all ${
                    done
                      ? 'bg-[#C65D32] border-[#C65D32] text-white'
                      : 'bg-white dark:bg-[#141715] border-[#D8CCBC] dark:border-neutral-700 text-[#5A645B] dark:text-neutral-400'
                  } ${active ? 'ring-4 ring-[#C65D32]/20' : ''}`}
                >
                  {step.key === 'delivered' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : step.key === 'out_for_delivery' ? (
                    <Truck className="w-3.5 h-3.5" />
                  ) : step.key === 'picked_up' ? (
                    <PackageCheck className="w-3.5 h-3.5" />
                  ) : (
                    idx + 1
                  )}
                </div>
                <span
                  className={`text-[10px] leading-tight font-semibold ${
                    done ? 'text-[#20251F] dark:text-[#FBF8F3]' : 'text-[#5A645B] dark:text-neutral-400'
                  }`}
                >
                  {t(step.labelKey) || step.fallback}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
