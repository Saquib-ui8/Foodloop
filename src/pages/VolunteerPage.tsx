import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, MapPin, PackageCheck, Truck, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DeliveryTimeline } from '../components/DeliveryTimeline';
import type { VolunteerTaskStatus } from '../types';

export const VolunteerPage: React.FC = () => {
  const { t, currentUser, effectiveRole, tasks, claimVolunteerTask, updateVolunteerTaskStatus } = useApp();
  const [proofFiles, setProofFiles] = useState<Record<string, File | null>>({});
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const openTasks = tasks.filter((tk) => tk.status === 'open');
  const myActiveTasks = tasks.filter(
    (tk) => currentUser && tk.volunteer_id === currentUser.id && tk.status !== 'delivered' && tk.status !== 'cancelled'
  );
  const myCompletedTasks = tasks.filter(
    (tk) => currentUser && tk.volunteer_id === currentUser.id && tk.status === 'delivered'
  );

  const handleClaim = async (taskId: string) => {
    if (busyTaskId) return;
    setBusyTaskId(taskId);
    const res = await claimVolunteerTask(taskId);
    setBusyTaskId(null);
    setFeedback(
      res.error
        ? { type: 'err', text: res.error }
        : { type: 'ok', text: 'Assignment accepted! Use the pickup & delivery buttons below.' }
    );
  };

  const handleAdvance = async (taskId: string, nextStatus: VolunteerTaskStatus, proof?: File | null) => {
    if (busyTaskId) return;
    setBusyTaskId(taskId);
    const res = await updateVolunteerTaskStatus(taskId, nextStatus, proof);
    setBusyTaskId(null);
    setFeedback(
      res.error
        ? { type: 'err', text: res.error }
        : { type: 'ok', text: `Status updated to ${nextStatus.replace(/_/g, ' ').toUpperCase()}.` }
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <header className="rounded-3xl bg-[#143D2B] text-[#FBF8F3] px-6 py-8 sm:px-10 sm:py-10 shadow-lg space-y-6 reveal-up">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.18em] !text-white">              <span className="h-1.5 w-1.5 rounded-full bg-[#C65D32]" aria-hidden="true" />
              Live Dispatch
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">{t('vol.hubTitle')}</h1>
            <p className="text-sm text-white/90 leading-relaxed">
              {t('vol.hubSub')}
            </p>
          </div>
          {!currentUser ? (
            <Link to="/signup" className="btn-primary shrink-0">Register as Volunteer</Link>
          ) : (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-2 text-xs font-bold text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-[#C65D32]" /> {currentUser.reward_points} pts
              </div>
              <Link
                to="/dashboard"
                className="inline-flex items-center justify-center rounded-xl border border-white/25 px-3.5 py-2 text-xs font-bold text-white hover:bg-white hover:text-[#143D2B] transition-all"
              >
                {t('nav.dashboard')}
              </Link>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/15">
          <div>
            <div className="text-2xl font-extrabold text-white">{openTasks.length}</div>
<div className="text-[11px] font-semibold uppercase tracking-wider text-[#FBF8F3] dark:text-[#DCE7DF]/85">Open</div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-[#C65D32]">{myActiveTasks.length}</div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#FBF8F3] dark:text-[#DCE7DF]/85">Active</div>
          </div>
          <div>
           <div className="text-2xl font-extrabold text-white">{myCompletedTasks.length}</div>            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#FBF8F3] dark:text-[#DCE7DF]/85">Completed</div>
          </div>
        </div>
      </header>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold ${
            feedback.type === 'ok'
              ? 'bg-[#143D2B] border-[#C6D5CA] text-[#DCE7DF]'
              : 'bg-rose-50 border-[#C65D32]/30 text-rose-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Open Tasks */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Truck className="w-5 h-5 text-[#C65D32]" /> {t('vol.openTasks')} ({openTasks.length})
          </h2>
          {openTasks.length === 0 ? (
            <div className="foodloop-card p-6 text-sm text-[#525E55] dark:text-[#AAB5AD] space-y-1">
         <div className="font-bold text-[#20251F] dark:text-white">No open volunteer assignments right now.</div>              <p className="text-xs">
                Assignments appear automatically as soon as a donor or Super Admin approves a volunteer-delivery food request.
              </p>
            </div>
          ) : (
            openTasks.map((tk) => (
              <div key={tk.id} className="foodloop-card p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-[#20251F] dark:text-[#FBF8F3]">{tk.food_name}</h3>
                    <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                      {tk.servings} servings
                      {tk.distance_km != null && tk.distance_km > 0 ? ` • ~${tk.distance_km} km` : ''} • +{tk.reward_points} pts
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 uppercase">
                    Waiting for Volunteer
                  </span>
                </div>
                <div className="text-xs space-y-1.5 text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">
                  <div className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#C65D32] shrink-0 mt-0.5" />
                    <span><strong>Pickup:</strong> {tk.pickup_address}</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-white shrink-0 mt-0.5" />
                    <span><strong>Deliver:</strong> {tk.delivery_address}</span>
                  </div>
                </div>
                <DeliveryTimeline task={tk} compact />
                <button
                  type="button"
                  disabled={busyTaskId === tk.id}
                  onClick={() => handleClaim(tk.id)}
                  className="btn-primary w-full !text-xs"
                >
                  {busyTaskId === tk.id ? t('common.loading') : t('vol.claimBtn')}
                </button>
              </div>
            ))
          )}
        </section>

        {/* Active & Completed Tasks */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <PackageCheck className="w-5 h-5 text-[#143D2B] dark:text-[#DCE7DF]" /> {t('vol.activeCompleted')}
          </h2>

          {myActiveTasks.map((tk) => {
            const isBusy = busyTaskId === tk.id;
            return (
              <div key={tk.id} className="foodloop-card p-5 space-y-4 border-[#C6D5CA] dark:border-[#143D2B]">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold">{tk.food_name}</h3>
                  <span className="rounded-full bg-[#143D2B] px-2.5 py-0.5 text-xs font-bold text-[#DCE7DF] uppercase">
                    {tk.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="text-xs space-y-1 text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">
                  <div><strong>Pickup:</strong> {tk.pickup_address}</div>
                  <div><strong>Deliver:</strong> {tk.delivery_address}</div>
                </div>

                <DeliveryTimeline task={tk} />

                <div className="flex flex-wrap gap-2">
                  {tk.status === 'assigned' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAdvance(tk.id, 'en_route_pickup')}
                      className="btn-outline !text-xs flex-1"
                    >
                      {isBusy ? 'Updating...' : 'En Route to Pickup'}
                    </button>
                  )}
                  {(tk.status === 'assigned' || tk.status === 'en_route_pickup') && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAdvance(tk.id, 'picked_up')}
                      className="btn-primary !text-xs flex-1"
                    >
                      {isBusy ? 'Updating...' : 'Confirm Food Collected'}
                    </button>
                  )}
                  {tk.status === 'picked_up' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAdvance(tk.id, 'out_for_delivery')}
                      className="btn-primary !text-xs flex-1"
                    >
                      {isBusy ? 'Updating...' : 'Mark Out for Delivery'}
                    </button>
                  )}
                  {(tk.status === 'picked_up' || tk.status === 'out_for_delivery') && (
                    <div className="w-full space-y-2 pt-2 border-t border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732]">
                      <label className="btn-outline !text-xs w-full cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {proofFiles[tk.id] ? `Proof: ${proofFiles[tk.id]?.name}` : 'Upload Delivery Proof Photo (Optional)'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) =>
                            setProofFiles((prev) => ({ ...prev, [tk.id]: e.target.files?.[0] ?? null }))
                          }
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAdvance(tk.id, 'delivered', proofFiles[tk.id])}
                        className="btn-secondary !text-xs w-full"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />{' '}
                        {isBusy ? 'Completing...' : `Confirm Successful Delivery (+${tk.reward_points} pts)`}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {myCompletedTasks.map((tk) => (
            <div key={tk.id} className="foodloop-card p-4 flex items-center justify-between gap-3 opacity-90">
              <div>
                <div className="font-bold text-sm">{tk.food_name}</div>
                <div className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
                  Delivered • +{tk.reward_points} pts awarded
                  {tk.delivery_proof_url ? ' • Proof uploaded' : ''}
                </div>
              </div>
              <CheckCircle2 className="w-5 h-5 text-[#143D2B] dark:text-[#DCE7DF] shrink-0" />
            </div>
          ))}

          {myActiveTasks.length === 0 && myCompletedTasks.length === 0 && (
            <div className="foodloop-card p-6 text-sm text-[#525E55] dark:text-[#AAB5AD]">
              {effectiveRole === 'volunteer' || currentUser?.role === 'admin'
                ? 'Accept an open rescue assignment on the left to unlock pickup and delivery actions.'
                : 'Sign in with a Volunteer account to manage delivery assignments.'}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
