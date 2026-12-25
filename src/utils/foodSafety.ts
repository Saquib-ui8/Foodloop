import type { DonationCategory, FoodSafetyCheck } from '../types';

const MAX_COOKED_SHELF_LIFE_HOURS = 12;
const MAX_PACKAGED_SHELF_LIFE_HOURS = 720; // 30 days
const DEFAULT_SUSPICIOUS_SERVINGS_THRESHOLD = 400;

export function validateFoodSafety(params: {
  category: DonationCategory;
  preparedAt: string;
  bestBefore: string;
  servings: number;
  quantityKg: number;
  hygieneConfirmed: boolean;
  storageCondition: 'hot_box' | 'refrigerated' | 'room_temp_sealed';
  bulkServingsThreshold?: number;
}): FoodSafetyCheck {
  const reasons: string[] = [];
  let requiresAdminReview = false;

  const now = Date.now();
  const preparedTime = new Date(params.preparedAt).getTime();
  const bestBeforeTime = new Date(params.bestBefore).getTime();

  if (Number.isNaN(preparedTime) || Number.isNaN(bestBeforeTime)) {
    return {
      passed: false,
      requiresAdminReview: false,
      reasons: ['Invalid preparation or best-before timestamp.'],
      shelfLifeHours: 0,
    };
  }

  if (preparedTime > now + 15 * 60 * 1000) {
    reasons.push('Preparation time cannot be in the future.');
  }

  if (bestBeforeTime <= now) {
    reasons.push('Food is already expired and cannot be donated for safety reasons.');
  }

  if (bestBeforeTime <= preparedTime) {
    reasons.push('Best-before time must be after preparation time.');
  }

  const shelfLifeHours = Math.max(0, (bestBeforeTime - preparedTime) / (1000 * 60 * 60));

  if (!params.hygieneConfirmed) {
    reasons.push('You must confirm hygienic preparation, clean packaging, and safe handling.');
  }

  if (params.category === 'cooked_meals') {
    if (shelfLifeHours > MAX_COOKED_SHELF_LIFE_HOURS) {
      requiresAdminReview = true;
      reasons.push(
        `Cooked meals exceeding ${MAX_COOKED_SHELF_LIFE_HOURS} hours shelf life require admin safety verification.`
      );
    }
    if (params.storageCondition === 'room_temp_sealed' && shelfLifeHours > 4) {
      requiresAdminReview = true;
      reasons.push('Unrefrigerated cooked food beyond 4 hours requires admin safety review.');
    }
  } else if (params.category === 'packaged_food' && shelfLifeHours > MAX_PACKAGED_SHELF_LIFE_HOURS) {
    requiresAdminReview = true;
    reasons.push('Long-term packaged goods require batch/expiry verification by an admin.');
  }

  const threshold = params.bulkServingsThreshold && params.bulkServingsThreshold > 0
    ? params.bulkServingsThreshold
    : DEFAULT_SUSPICIOUS_SERVINGS_THRESHOLD;

  if (params.servings >= threshold || params.quantityKg >= 150) {
    requiresAdminReview = true;
    reasons.push(
      `Large bulk donation (>= ${threshold} servings or 150 kg) flagged for Super Admin verification prior to public listing.`
    );
  }

  const kgPerServing = params.quantityKg / Math.max(1, params.servings);
  if (kgPerServing < 0.05 || kgPerServing > 2.5) {
    requiresAdminReview = true;
    reasons.push('Unusual weight-to-serving ratio flagged for quick verification.');
  }

  const hardErrors = reasons.filter(
    (r) =>
      r.includes('already expired') ||
      r.includes('cannot be in the future') ||
      r.includes('must be after') ||
      r.includes('must confirm hygienic')
  );

  return {
    passed: hardErrors.length === 0,
    requiresAdminReview,
    reasons,
    shelfLifeHours: Number(shelfLifeHours.toFixed(1)),
  };
}

export function isDonationExpired(bestBefore: string): boolean {
  return new Date(bestBefore).getTime() <= Date.now();
}
