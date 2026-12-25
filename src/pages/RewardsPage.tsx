import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Download, Flame, HeartHandshake, Leaf, ShieldCheck, Trophy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ImpactCalculatorWidget } from '../components/ImpactCalculatorWidget';
import { downloadDonationCertificate } from '../utils/certificateGenerator';

const LEVELS = [
  { name: 'Bronze', min: 0, max: 249, color: 'text-orange-700 bg-orange-50 border-orange-200' },
  { name: 'Silver', min: 250, max: 499, color: 'text-slate-700 bg-slate-100 border-slate-300' },
  { name: 'Gold', min: 500, max: 999, color: 'text-amber-700 bg-amber-50 border-amber-300' },
  { name: 'Platinum', min: 1000, max: Infinity, color: 'text-indigo-700 bg-indigo-50 border-indigo-300' },
];

export const RewardsPage: React.FC = () => {
  const { t, currentUser, users, organisations, badges, certificates, stats } = useApp();
  const [boardTab, setBoardTab] = useState<'all' | 'donors' | 'volunteers' | 'organisations'>('all');

  const userPoints = currentUser?.reward_points ?? 0;
  const currentLevel = LEVELS.find((l) => userPoints >= l.min && userPoints <= l.max) || LEVELS[0];
  const nextLevel = LEVELS.find((l) => l.min > userPoints);
  const progressPct = nextLevel
    ? Math.min(100, Math.round(((userPoints - currentLevel.min) / (nextLevel.min - currentLevel.min)) * 100))
    : 100;

  const filteredUsers = [...users]
    .filter((u) => {
      if (u.role === 'admin' || u.is_suspended) return false;
      if (boardTab === 'donors') return ['restaurant', 'hotel', 'individual_donor'].includes(u.role);
      if (boardTab === 'volunteers') return u.role === 'volunteer';
      return true;
    })
    .sort((a, b) => b.reward_points - a.reward_points)
    .slice(0, 10);

  const orgLeaderboard = organisations
    .filter((o) => o.verified_status === 'verified')
    .map((o) => {
      const owner = users.find((u) => u.id === o.owner_id);
      return { org: o, points: owner?.reward_points ?? 0 };
    })
    .sort((a, b) => b.points - a.points)
    .slice(0, 10);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-[#20251F] dark:text-[#FBF8F3]">{t('nav.rewards')}</h1>
          <p className="text-sm text-[#525E55] dark:text-[#AAB5AD] mt-1">
            Points, streaks, tiers, and A4 certificates are strictly awarded only for verified completed food rescues.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {stats.isSampleData && (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              Sample Leaderboard Data
            </span>
          )}
          <Link to="/verify-certificate" className="btn-outline !text-xs">
            <ShieldCheck className="w-4 h-4 text-[#143D2B] dark:text-[#DCE7DF]" /> {t('rew.verifyCertBtn')}
          </Link>
        </div>
      </div>

      {/* Reward Levels (Bronze, Silver, Gold, Platinum) */}
      <section className="foodloop-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">{t('rew.levelsTitle')}</h2>
            <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
              {currentUser
                ? `Your Tier: ${currentLevel.name} (${userPoints} pts) • Current Streak: ${currentUser.streak_days || 0} days`
                : 'Sign in to track your personal reward level and daily rescue streak.'}
            </p>
          </div>
          {currentUser && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEE7DC] dark:bg-[#1B221E] px-3 py-1 text-xs font-bold text-[#C65D32]">
              <Flame className="w-3.5 h-3.5" /> {currentUser.streak_days || 0} Day Streak
            </span>
          )}
        </div>

        <div className="h-2.5 w-full rounded-full bg-[#FFFCF6] dark:bg-[#1F2421] dark:bg-[#2A312D] overflow-hidden">
          <div className="h-full bg-gradient-to-r from-[#C65D32] to-[#143D2B] rounded-full transition-all" style={{ width: `${progressPct}%` }} />
        </div>
        {nextLevel && currentUser && (
          <p className="text-[11px] text-[#525E55] dark:text-[#AAB5AD]">
            {nextLevel.min - userPoints} more verified points to reach <strong>{nextLevel.name}</strong>!
          </p>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          {LEVELS.map((lvl) => (
            <div key={lvl.name} className={`rounded-xl border p-3 text-center ${lvl.color}`}>
              <div className="font-extrabold text-sm">{lvl.name}</div>
              <div className="text-[11px] font-semibold">
                {lvl.max === Infinity ? `${lvl.min}+ pts` : `${lvl.min}–${lvl.max} pts`}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Achievement Badges */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Award className="w-5 h-5 text-[#C65D32]" /> Achievement Badges &amp; Milestones
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {badges.map((b) => {
            const unlocked = userPoints >= b.points_required;
            return (
              <div key={b.id} className={`foodloop-card p-5 space-y-2 ${unlocked ? 'border-[#143D2B]' : 'opacity-75'}`}>
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEE7DC] dark:bg-[#1B221E] dark:bg-[#C65D32]/20 text-[#C65D32]">
                    {b.code === 'zero_waste_champ' ? (
                      <Leaf className="w-5 h-5 text-[#143D2B] dark:text-[#DCE7DF]" />
                    ) : b.code === 'city_guardian' ? (
                      <ShieldCheck className="w-5 h-5 text-indigo-500" />
                    ) : (
                      <HeartHandshake className="w-5 h-5" />
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      unlocked ? 'bg-[#143D2B] text-[#DCE7DF]' : 'bg-[#FFFCF6] dark:bg-[#1F2421] dark:bg-[#2A312D] text-[#AAB5AD]'
                    }`}
                  >
                    {unlocked ? 'Unlocked' : `${b.points_required} pts`}
                  </span>
                </div>
                <h3 className="font-bold text-[#20251F] dark:text-[#FBF8F3]">{b.name}</h3>
                <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">{b.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Leaderboards & Certificates */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 foodloop-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" /> Community Leaderboards
            </h2>
            <div className="flex flex-wrap gap-1">
              {(['all', 'donors', 'volunteers', 'organisations'] as const).map((tabKey) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setBoardTab(tabKey)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold capitalize cursor-pointer ${
                    boardTab === tabKey ? 'bg-[#C65D32] text-white' : 'bg-[#FFFCF6] dark:bg-[#1F2421] dark:bg-[#2A312D] text-[#C8D1CA] dark:text-neutral-300'
                  }`}
                >
                  {tabKey}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {boardTab === 'organisations' ? (
              orgLeaderboard.length === 0 ? (
                <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">No verified organisations ranked yet.</p>
              ) : (
                orgLeaderboard.map((item, idx) => (
                  <div key={item.org.id} className="flex items-center justify-between rounded-xl border border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] p-3.5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#143D2B] text-xs font-extrabold text-[#DCE7DF]">
                        #{idx + 1}
                      </span>
                      <div>
                        <div className="font-bold text-sm">{item.org.name}</div>
                        <div className="text-[11px] text-[#525E55] dark:text-[#AAB5AD] uppercase">{item.org.type} • {item.org.city}</div>
                      </div>
                    </div>
                    <div className="text-sm font-extrabold text-[#143D2B] dark:text-[#DCE7DF]">{item.points} pts</div>
                  </div>
                ))
              )
            ) : (
              filteredUsers.map((u, idx) => (
                <div key={u.id} className="flex items-center justify-between rounded-xl border border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] p-3.5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EEE7DC] dark:bg-[#1B221E] text-xs font-extrabold text-[#C65D32]">
                      #{idx + 1}
                    </span>
                    <div>
                      <div className="font-bold text-sm">{u.full_name}</div>
                      <div className="text-[11px] text-[#525E55] dark:text-[#AAB5AD]">{t(`role.${u.role}`)} • {u.city || 'India'}</div>
                    </div>
                  </div>
                  <div className="text-sm font-extrabold text-[#143D2B] dark:text-[#DCE7DF]">{u.reward_points} pts</div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 foodloop-card p-6 space-y-4">
          <h2 className="text-lg font-bold">Downloadable A4 Certificates</h2>
          {certificates.length === 0 ? (
            <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
              Complete a verified donation delivery to receive your FoodLoop Gratitude Certificate.
            </p>
          ) : (
            <div className="space-y-3">
              {certificates.map((cert) => (
                <div key={cert.id} className="rounded-xl bg-[#FFFDF7] dark:bg-slate-800/60 border border-amber-200 dark:border-slate-700 p-4 space-y-2">
                  <div className="text-[11px] font-mono font-bold text-[#064E3B] dark:text-[#DCE7DF]">
                    {cert.certificate_number}
                  </div>
                  <div className="font-bold text-sm">{cert.food_name}</div>
                  <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                    {cert.recipient_name} • {cert.servings} meals • {cert.quantity_kg} kg
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => downloadDonationCertificate(cert)} className="btn-primary !text-xs flex-1">
                      <Download className="w-3.5 h-3.5" /> Print / PDF
                    </button>
                    <Link to={`/verify-certificate/${cert.certificate_number}`} className="btn-outline !text-xs">
                      Verify
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <ImpactCalculatorWidget />
    </div>
  );
};
