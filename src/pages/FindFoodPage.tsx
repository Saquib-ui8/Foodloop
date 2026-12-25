import React, { useMemo, useState } from 'react';
import { Filter, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DonationCard } from '../components/DonationCard';
import type { DonationCategory, DonationStatus } from '../types';

export const FindFoodPage: React.FC = () => {
  const { t, donations } = useApp();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | DonationCategory>('all');
  const [city, setCity] = useState('all');
  const [availability, setAvailability] = useState<'all' | DonationStatus>('available');
  const [sortBy, setSortBy] = useState<'urgent' | 'servings' | 'newest'>('urgent');

  const cities = useMemo(
    () => Array.from(new Set(donations.map((d) => d.city).filter(Boolean))).sort(),
    [donations]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return donations
      .filter((d) => {
        if (d.status === 'rejected' || d.status === 'cancelled' || d.status === 'draft') return false;
        if (availability !== 'all' && d.status !== availability) return false;
        if (category !== 'all' && d.category !== category) return false;
        if (city !== 'all' && d.city.toLowerCase() !== city.toLowerCase()) return false;
        if (q) {
          const hay = `${d.food_name} ${d.donor_name ?? ''} ${d.pickup_address} ${d.city}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'urgent') {
          return new Date(a.best_before).getTime() - new Date(b.best_before).getTime();
        }
        if (sortBy === 'servings') return b.servings - a.servings;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [availability, category, city, donations, search, sortBy]);

  const categoryPills: Array<{ key: 'all' | DonationCategory; label: string }> = [
    { key: 'all', label: t('market.allCategories') },
    { key: 'cooked_meals', label: t('cat.cooked_meals') },
    { key: 'rice_and_grains', label: t('cat.rice_and_grains') },
    { key: 'bakery_products', label: t('cat.bakery_products') },
    { key: 'fruits', label: t('cat.fruits') },
    { key: 'vegetables', label: t('cat.vegetables') },
    { key: 'packaged_food', label: t('cat.packaged_food') },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      {/* Editorial Discovery Header */}
      <header className="rounded-3xl bg-[#143D2B] text-[#FBF8F3] px-6 py-8 sm:px-10 sm:py-10 flex flex-col md:flex-row md:items-end justify-between gap-6 shadow-lg reveal-up">
        <div className="space-y-2 max-w-2xl">
         <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.18em] text-white">            <span className="h-1.5 w-1.5 rounded-full bg-[#C65D32]" aria-hidden="true" />
            Live Food Discovery
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            {t('market.title')}
          </h1>
        <p className="text-sm text-white/90 leading-relaxed">{t('market.sub')}</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="rounded-2xl bg-white/10 border border-white/15 px-5 py-3 text-center">
            <div className="text-2xl font-extrabold text-white">{filtered.length}</div>
           <div className="text-[11px] font-semibold uppercase tracking-wider text-[#FBF8F3]">Listings</div>          </div>
        </div>
      </header>

      {/* Quick Category Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {categoryPills.map((pill) => {
          const active = category === pill.key;
          return (
            <button
              key={pill.key}
              type="button"
              onClick={() => setCategory(pill.key)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-all cursor-pointer border ${
                active
                  ? 'bg-[#C65D32] border-[#C65D32] text-white shadow-sm'
                  : 'bg-[#FFFFFF] dark:bg-[#1F2421] border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] text-[#20251F] dark:text-[#FBF8F3] hover:border-[#C65D32]/60'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* Filters & Search Toolbar */}
      <div className="foodloop-card p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-[#5A645B] dark:text-neutral-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('market.searchPlaceholder')}
            className="input-field !ps-10"
          />
        </div>

        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value as 'all' | DonationCategory)}
          className="input-field"
        >
          <option value="all">{t('market.allCategories')}</option>
          <option value="cooked_meals">{t('cat.cooked_meals')}</option>
          <option value="rice_and_grains">{t('cat.rice_and_grains')}</option>
          <option value="fruits">{t('cat.fruits')}</option>
          <option value="vegetables">{t('cat.vegetables')}</option>
          <option value="bakery_products">{t('cat.bakery_products')}</option>
          <option value="packaged_food">{t('cat.packaged_food')}</option>
          <option value="other">{t('cat.other')}</option>
        </select>

        <select
          aria-label="Filter by city"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="input-field"
        >
          <option value="all">{t('market.allCities')}</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            aria-label="Filter by status"
            value={availability}
            onChange={(e) => setAvailability(e.target.value as 'all' | DonationStatus)}
            className="input-field"
          >
            <option value="available">{t('status.available')}</option>
            <option value="all">{t('market.allStatuses')}</option>
            <option value="requested">{t('status.requested')}</option>
            <option value="accepted">{t('status.accepted')}</option>
          </select>
          <select
            aria-label="Sort food donations"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'urgent' | 'servings' | 'newest')}
            className="input-field"
          >
            <option value="urgent">Soonest Expiry</option>
            <option value="servings">Most Servings</option>
            <option value="newest">Newest</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="foodloop-card p-12 text-center space-y-3 border-dashed">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFFCF6] dark:bg-[#1F2421] dark:bg-[#2A312D] text-[#143D2B] dark:text-[#DCE7DF]">
            <Filter className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-[#20251F] dark:text-[#FBF8F3]">{t('market.empty')}</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategory('all');
              setCity('all');
              setAvailability('available');
            }}
            className="btn-outline !text-xs !py-1.5 !px-4"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((d) => (
            <DonationCard key={d.id} donation={d} />
          ))}
        </div>
      )}
    </div>
  );
};
