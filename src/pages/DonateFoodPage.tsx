import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, ShieldCheck, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { DonationCategory } from '../types';
import { validateFoodSafety } from '../utils/foodSafety';
import { LocationPicker, type PickedCoords } from '../components/LocationPicker';

const toLocalDatetimeInput = (date: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`;
};

const sanitizePositiveIntInput = (raw: string): string => {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';
  return digits.replace(/^0+(?=\d)/, '');
};

const sanitizePositiveDecimalInput = (raw: string): string => {
  const cleaned = raw.replace(/[^\d.]/g, '');
  const parts = cleaned.split('.');
  const normalized = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : cleaned;
  if (!normalized) return '';
  return normalized.replace(/^0+(?=\d)/, '');
};

export const DonateFoodPage: React.FC = () => {
  const { t, currentUser, isOrgApproved, myOrganisation, platformSettings, createDonation } = useApp();
  const navigate = useNavigate();

  const now = new Date();
  const defaultPrepared = toLocalDatetimeInput(new Date(now.getTime() - 60 * 60 * 1000));
  const defaultBestBefore = toLocalDatetimeInput(new Date(now.getTime() + 5 * 60 * 60 * 1000));

  const [foodName, setFoodName] = useState('');
  const [category, setCategory] = useState<DonationCategory>('cooked_meals');
  const [quantityKgInput, setQuantityKgInput] = useState('');
  const [quantityLabel, setQuantityLabel] = useState('');
  const [servingsInput, setServingsInput] = useState('');
  const [preparedAt, setPreparedAt] = useState(defaultPrepared);
  const [bestBefore, setBestBefore] = useState(defaultBestBefore);
  const [storageCondition, setStorageCondition] = useState<'hot_box' | 'refrigerated' | 'room_temp_sealed'>('hot_box');
  const [pickupAddress, setPickupAddress] = useState(currentUser?.location || '');
  const [city, setCity] = useState(currentUser?.city || '');
  const [pickupCoords, setPickupCoords] = useState<PickedCoords | null>(null);
  const [description, setDescription] = useState('');
  const [dietaryText, setDietaryText] = useState('Vegetarian');
  const [allergensText, setAllergensText] = useState('');
  const [hygieneConfirmed, setHygieneConfirmed] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>('/images/biryani-rice.jpg');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const parsedKg = Number(quantityKgInput) || 0;
  const parsedServings = Number(servingsInput) || 0;

  const safetyPreview = useMemo(
    () =>
      validateFoodSafety({
        category,
        preparedAt,
        bestBefore,
        servings: parsedServings > 0 ? parsedServings : 1,
        quantityKg: parsedKg > 0 ? parsedKg : 1,
        hygieneConfirmed,
        storageCondition,
        bulkServingsThreshold: platformSettings.auto_flag_servings_threshold,
      }),
    [bestBefore, category, hygieneConfirmed, parsedKg, parsedServings, platformSettings.auto_flag_servings_threshold, preparedAt, storageCondition]
  );

  const canDonate = currentUser && ['restaurant', 'hotel', 'individual_donor', 'ngo', 'admin'].includes(currentUser.role);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResultMsg(null);

    if (!Number.isInteger(parsedServings) || parsedServings < 1) {
      setError('Please enter a valid positive number of estimated people servings (at least 1).');
      return;
    }
    if (parsedKg <= 0) {
      setError('Please enter a valid food weight in kilograms (greater than 0).');
      return;
    }

    setSubmitting(true);
    const res = await createDonation({
      food_name: foodName,
      category,
      quantity_kg: parsedKg,
      quantity_label: quantityLabel.trim() || `${parsedServings} servings pack`,
      servings: parsedServings,
      prepared_at: new Date(preparedAt).toISOString(),
      best_before: new Date(bestBefore).toISOString(),
      pickup_address: pickupAddress,
      city,
      latitude: pickupCoords?.lat ?? null,
      longitude: pickupCoords?.lng ?? null,
      description,
      dietary_tags: dietaryText.split(',').map((s) => s.trim()).filter(Boolean),
      allergens: allergensText.split(',').map((s) => s.trim()).filter(Boolean),
      hygiene_confirmed: hygieneConfirmed,
      storage_condition: storageCondition,
      photoFile,
      photoFallbackUrl: photoPreview,
    });

    setSubmitting(false);
    if (res.error) setError(res.error);
    else {
      setResultMsg(
        res.flagged
          ? `Donation submitted with Pending Verification status because it triggered safety or bulk review (threshold: ${platformSettings.auto_flag_servings_threshold} servings). Super Admin will verify it shortly.`
          : 'Donation published! NGOs and recipients can now request it.'
      );
      setTimeout(() => navigate('/dashboard'), 1500);
    }
  };

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <div className="foodloop-card p-8 space-y-4">
          <h1 className="text-2xl font-extrabold">{t('donate.title')}</h1>
          <p className="text-sm text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">
            Please sign in as a Restaurant, Hotel, Individual Donor, or approved NGO to submit surplus food.
          </p>
          <div className="flex justify-center gap-3">
            <Link to="/login" className="btn-primary">{t('nav.login')}</Link>
            <Link to="/signup" className="btn-outline">{t('nav.signUp')}</Link>
          </div>
        </div>
      </div>
    );
  }

  if (!canDonate) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="foodloop-card p-8 space-y-3">
          <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
          <h1 className="text-xl font-bold">Role Restriction</h1>
          <p className="text-sm text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">
            Your role (<strong>{t(`role.${currentUser.role}`)}</strong>) does not create donations. Use{' '}
            <Link to="/find-food" className="text-[#C65D32] font-bold underline">Find Food</Link> or{' '}
            <Link to="/volunteer" className="text-[#143D2B] dark:text-[#DCE7DF] font-bold underline">Volunteer Hub</Link>.
          </p>
        </div>
      </div>
    );
  }

  if (!isOrgApproved) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="foodloop-card p-8 space-y-4 border-amber-200 dark:border-amber-900">
          <Clock className="w-10 h-10 text-amber-500 mx-auto" />
          <h1 className="text-xl font-extrabold">Organisation Approval Pending</h1>
          <p className="text-sm text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">{t('org.pendingBanner')}</p>
          {myOrganisation?.admin_notes && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 p-3 text-xs font-semibold text-amber-800 dark:text-amber-200">
              Admin Note: {myOrganisation.admin_notes}
            </div>
          )}
          <Link to="/dashboard" className="btn-outline inline-flex">Return to Dashboard</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold text-[#20251F] dark:text-[#FBF8F3]">{t('donate.title')}</h1>
        <p className="text-sm text-[#525E55] dark:text-[#AAB5AD] mt-1">{t('donate.sub')}</p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 foodloop-card p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t('donate.foodName')}</label>
              <input
                type="text"
                required
                minLength={2}
                value={foodName}
                onChange={(e) => setFoodName(e.target.value)}
                className="input-field"
                placeholder="e.g., Dal Tadka, Jeera Rice & Phulka"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('donate.category')}</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DonationCategory)}
                className="input-field"
              >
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t('donate.quantityKg')}</label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={quantityKgInput}
                onChange={(e) => setQuantityKgInput(sanitizePositiveDecimalInput(e.target.value))}
                placeholder="e.g., 12.5"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('donate.servings')}</label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={servingsInput}
                onChange={(e) => setServingsInput(sanitizePositiveIntInput(e.target.value))}
                placeholder="e.g., 50"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('donate.storage')}</label>
              <select
                value={storageCondition}
                onChange={(e) =>
                  setStorageCondition(e.target.value as 'hot_box' | 'refrigerated' | 'room_temp_sealed')
                }
                className="input-field"
              >
                <option value="hot_box">Insulated Hot Box (&gt;60°C)</option>
                <option value="refrigerated">Refrigerated (&lt;5°C)</option>
                <option value="room_temp_sealed">Sealed Room Temp</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">{t('donate.quantityLabel')}</label>
            <input
              type="text"
              required
              value={quantityLabel}
              onChange={(e) => setQuantityLabel(e.target.value)}
              placeholder="e.g., 3 sealed stainless trays / 50 eco meal boxes"
              className="input-field"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t('donate.preparedAt')}</label>
              <input
                type="datetime-local"
                required
                value={preparedAt}
                onChange={(e) => setPreparedAt(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('donate.bestBefore')}</label>
              <input
                type="datetime-local"
                required
                value={bestBefore}
                onChange={(e) => setBestBefore(e.target.value)}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">{t('donate.pickupAddress')}</label>
              <input
                type="text"
                required
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                className="input-field"
                placeholder="Shop / Building, Locality, Landmark"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.city')}</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="input-field"
                placeholder="e.g., Mira Road / Mumbai / Pune"
              />
            </div>
          </div>

          <LocationPicker
            label="Pin Exact Pickup Location (Optional for accurate ETA)"
            initialQuery={[pickupAddress, city].filter(Boolean).join(', ')}
            value={pickupCoords}
            onChange={setPickupCoords}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Dietary Tags (comma separated)</label>
              <input
                type="text"
                value={dietaryText}
                onChange={(e) => setDietaryText(e.target.value)}
                className="input-field"
                placeholder="Pure Veg, Jain, Eggless"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('donate.allergens')}</label>
              <input
                type="text"
                value={allergensText}
                onChange={(e) => setAllergensText(e.target.value)}
                className="input-field"
                placeholder="Dairy, Peanuts, Gluten"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">{t('donate.description')}</label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input-field"
              placeholder="Packaging details, spice level, pickup instructions..."
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-xl bg-[#143D2B] dark:bg-[#143D2B]/30 p-3.5 text-xs font-medium text-[#DCE7DF] dark:text-[#1F2421] cursor-pointer">
            <input
              type="checkbox"
              checked={hygieneConfirmed}
              onChange={(e) => setHygieneConfirmed(e.target.checked)}
              className="mt-0.5 accent-[#143D2B]"
              required
            />
       <span className="text-white">{t('donate.hygieneCheck')}</span>
          </label>

          {error && <p className="text-xs font-bold text-rose-600">{error}</p>}
          {resultMsg && <p className="text-xs font-bold text-[#143D2B] dark:text-[#DCE7DF]">{resultMsg}</p>}

          <button type="submit" disabled={submitting} className="btn-primary w-full !py-3">
            {submitting ? t('common.loading') : t('donate.submit')}
          </button>
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div className="foodloop-card p-5 space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#525E55] dark:text-[#AAB5AD]">
              {t('donate.photo')}
            </label>
            <img
              src={photoPreview}
              alt="Donation preview"
              className="h-44 w-full rounded-xl object-cover border border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732]"
            />
            <label className="btn-outline w-full cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>Choose Image</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoChange}
                className="sr-only"
              />
            </label>
          </div>

          <div className="foodloop-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold">
              <ShieldCheck className={`w-5 h-5 ${safetyPreview.passed ? 'text-[#143D2B] dark:text-[#DCE7DF]' : 'text-rose-500'}`} />
              Automated Food Safety Check
            </div>
            <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
              Estimated Shelf Life: <strong>{safetyPreview.shelfLifeHours} hrs</strong> • Bulk review threshold:{' '}
              <strong>{platformSettings.auto_flag_servings_threshold} servings</strong>
            </div>
            {safetyPreview.reasons.length === 0 ? (
              <div className="flex items-center gap-2 text-xs font-semibold text-[#143D2B] dark:text-[#DCE7DF]">
                <CheckCircle2 className="w-4 h-4" /> Passes automated hygiene &amp; expiry rules.
              </div>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {safetyPreview.reasons.map((r) => (
                  <li key={r} className="rounded-lg bg-amber-50 dark:bg-amber-950/50 p-2 text-amber-800 dark:text-amber-200">
                    {r}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};
