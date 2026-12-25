import type { VolunteerTask, VolunteerTaskStatus } from '../types';

export interface DeliveryEstimate {
  available: boolean;
  badgeText: string;
  arrivalWindowText: string;
  note: string;
}

/**
 * Honest, transparent approximate delivery time estimator.
 * Never fabricates live GPS coordinates or exact routes; computes an approximate
 * range solely from known task stage and declared distance (if positive).
 */
export function estimateDeliveryTime(task: Pick<
  VolunteerTask,
  'status' | 'distance_km' | 'estimated_minutes_min' | 'estimated_minutes_max' | 'estimated_arrival_at' | 'delivered_at' | 'created_at'
>): DeliveryEstimate {
  if (task.status === 'delivered') {
    const doneTime = task.delivered_at
      ? new Date(task.delivered_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      : 'Completed';
    return {
      available: true,
      badgeText: 'DELIVERED',
      arrivalWindowText: `Delivered at ${doneTime}`,
      note: 'Verified food rescue completed.',
    };
  }

  if (task.status === 'cancelled') {
    return {
      available: false,
      badgeText: 'CANCELLED',
      arrivalWindowText: 'Delivery cancelled',
      note: 'This rescue task is no longer active.',
    };
  }

  // Use stored estimate if available, otherwise compute approximate urban India range from distance_km
  let minMins = task.estimated_minutes_min ?? null;
  let maxMins = task.estimated_minutes_max ?? null;

  if (minMins === null || maxMins === null) {
    const km = Number(task.distance_km);
    if (!Number.isFinite(km) || km <= 0) {
      return {
        available: false,
        badgeText: 'ESTIMATED DELIVERY: TIME NOT AVAILABLE',
        arrivalWindowText: 'Approximate delivery window unavailable until pickup distance is confirmed.',
        note: 'Status timeline updates in real time as the volunteer confirms each step.',
      };
    }

    // Honest approximate urban delivery windows based on stage + distance (~18-24 km/h urban + 10 min pickup/handover buffer)
    const stageOffset =
      task.status === 'out_for_delivery'
        ? { min: 10, max: 18 }
        : task.status === 'picked_up'
        ? { min: 15, max: 25 }
        : task.status === 'en_route_pickup'
        ? { min: 20, max: 35 }
        : { min: 25, max: 40 };

    const travelMin = Math.round(km * 2.5);
    const travelMax = Math.round(km * 4);
    minMins = Math.max(10, stageOffset.min + Math.round(travelMin * 0.4));
    maxMins = Math.max(minMins + 10, stageOffset.max + Math.round(travelMax * 0.4));
  }

  const now = Date.now();
  const etaStart = new Date(now + minMins * 60000).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const etaEnd = new Date(now + maxMins * 60000).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return {
    available: true,
    badgeText: `ESTIMATED DELIVERY: ${minMins}–${maxMins} MINUTES`,
    arrivalWindowText: `Approx. arrival between ${etaStart} – ${etaEnd}`,
    note: 'Approximate estimate based on stage & distance; updates at each verified handoff.',
  };
}

export const DELIVERY_TIMELINE_STEPS: { key: VolunteerTaskStatus; labelKey: string; fallback: string }[] = [
  { key: 'open', labelKey: 'eta.stepAccepted', fallback: 'Request Accepted' },
  { key: 'assigned', labelKey: 'eta.stepAssigned', fallback: 'Volunteer Assigned' },
  { key: 'picked_up', labelKey: 'eta.stepPickedUp', fallback: 'Food Picked Up' },
  { key: 'out_for_delivery', labelKey: 'eta.stepOutForDelivery', fallback: 'Out for Delivery' },
  { key: 'delivered', labelKey: 'eta.stepDelivered', fallback: 'Delivered' },
];

export function getTimelineStepIndex(status: VolunteerTaskStatus): number {
  switch (status) {
    case 'open':
      return 0;
    case 'assigned':
    case 'en_route_pickup':
      return 1;
    case 'picked_up':
      return 2;
    case 'out_for_delivery':
      return 3;
    case 'delivered':
      return 4;
    default:
      return -1;
  }
}
