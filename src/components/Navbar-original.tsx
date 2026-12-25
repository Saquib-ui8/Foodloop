import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Globe,
  LogOut,
  Menu,
  Moon,
  Shield,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { Logo } from './Logo';
import { useApp } from '../context/AppContext';
import { SUPPORTED_LANGUAGES } from '../i18n/translations';
import type { Language } from '../types';

export const Navbar: React.FC = () => {
  const {
    t,
    language,
    setLanguage,
    theme,
    toggleTheme,
    currentUser,
    previewRole,
    setPreviewRole,
    effectiveRole,
    platformSettings,
    signOut,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    isLiveBackend,
  } = useApp();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const userNotifs = notifications.filter((n) => currentUser && n.user_id === currentUser.id);
  const unreadCount = userNotifs.filter((n) => !n.is_read).length;

  const isAdminActive = currentUser?.role === 'admin' && !previewRole;

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `px-2.5 2xl:px-3 py-1.5 rounded-xl text-[13px] 2xl:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
      isActive
        ? 'text-white bg-[#C65D32]'
        : 'text-[#FBF8F3]/90 hover:text-white hover:bg-[#1F2421]'
    }`;

  const handleLogout = async () => {
    await signOut();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-neutral-800 bg-[#141715]/95 text-[#FBF8F3] backdrop-blur-md">
      {!isLiveBackend && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200/80 dark:border-amber-900 px-4 py-1 text-center text-xs font-medium text-amber-800 dark:text-amber-200">
          <span className="font-bold">{t('common.demoMode')}:</span> {t('stats.sampleLabel')}
        </div>
      )}

      {currentUser?.role === 'admin' && previewRole && (
        <div className="bg-[#C65D32] px-4 py-1.5 text-center text-xs font-bold text-white flex flex-wrap items-center justify-center gap-3">
          <span>
            Role Preview Active (UI Simulation): Viewing as{' '}
            <span className="uppercase underline">{t(`role.${previewRole}`)}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setPreviewRole(null);
              navigate('/admin');
            }}
            className="rounded-lg bg-white/20 hover:bg-white/30 px-2.5 py-0.5 text-[11px] font-extrabold cursor-pointer"
          >
            Exit Preview → Super Admin
          </button>
        </div>
      )}

      <div className="mx-auto flex max-w-[88rem] items-center justify-between gap-2 sm:gap-4 px-3 py-2.5 sm:px-6 lg:px-8">
        <Link to="/" aria-label="FOODLOOP Home" className="shrink-0 flex items-center">
          <Logo onDark />
        </Link>

        {/* Desktop Nav — isolated flexible middle zone prevents overlap at all viewport widths */}
        <nav className="hidden xl:flex min-w-0 flex-1 flex-wrap items-center justify-center gap-1" aria-label="Main navigation">
          <NavLink to="/" className={navLinkClass} end>{t('nav.home')}</NavLink>
          <NavLink to="/how-it-works" className={navLinkClass}>{t('nav.howItWorks')}</NavLink>
          {(effectiveRole === null || ['restaurant', 'hotel', 'individual_donor', 'ngo', 'admin'].includes(effectiveRole)) && (
            <NavLink to="/donate" className={navLinkClass}>{t('nav.donateFood')}</NavLink>
          )}
          <NavLink to="/find-food" className={navLinkClass}>{t('nav.findFood')}</NavLink>
          {(platformSettings.community_enabled || isAdminActive) && (
            <NavLink to="/community" className={navLinkClass}>{t('nav.community')}</NavLink>
          )}
          <NavLink to="/about" className={navLinkClass}>{t('nav.aboutUs')}</NavLink>
          <NavLink to="/contact" className={navLinkClass}>{t('nav.contact')}</NavLink>
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="relative flex items-center shrink-0">
            <Globe className="hidden sm:block w-4 h-4 text-[#96A299] pointer-events-none absolute start-2.5" aria-hidden="true" />
            <select
              aria-label="Select Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
              className="max-w-[84px] sm:max-w-[124px] rounded-xl border border-neutral-700 bg-[#1F2421] ps-2 sm:ps-8 pe-1.5 sm:pe-2.5 py-1.5 text-xs font-semibold text-[#FBF8F3] focus:outline-none focus:border-[#C65D32] truncate"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeName}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-1.5 sm:p-2 rounded-xl border border-neutral-700 bg-[#1F2421] text-[#FBF8F3] hover:bg-neutral-700 transition-colors cursor-pointer shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          {currentUser ? (
            <>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label="Notifications"
                  className="relative p-2 rounded-xl border border-[#2F3732] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -end-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#FF5A5F] text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute end-0 mt-2 w-80 rounded-2xl bg-white dark:bg-[#11182D] border border-[#2F3732] shadow-2xl p-3 z-50">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#2F3732]">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#AAB5AD]">
                        Notifications ({unreadCount} unread)
                      </span>
                      <div className="flex items-center gap-2">
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => markAllNotificationsRead()}
                            className="text-[11px] font-semibold text-[#10B981] hover:underline flex items-center gap-1"
                          >
                            <CheckCheck className="w-3 h-3" /> Read all
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          className="text-xs text-[#96A299] hover:text-[#C8D1CA]"
                        >
                          {t('common.close')}
                        </button>
                      </div>
                    </div>
                    {userNotifs.length === 0 ? (
                      <p className="py-5 text-center text-xs text-[#96A299]">No notifications yet.</p>
                    ) : (
                      <div className="max-h-72 overflow-y-auto space-y-2">
                        {userNotifs.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              markNotificationRead(n.id);
                              setNotifOpen(false);
                              if (n.link) navigate(n.link);
                            }}
                            className={`w-full text-start p-2.5 rounded-xl text-xs transition-colors ${
                              n.is_read
                                ? 'bg-slate-50 dark:bg-slate-800/50 text-[#AAB5AD]'
                                : 'bg-[#FFF1F2] dark:bg-slate-800 text-[#FBF8F3] dark:text-slate-100 font-medium'
                            }`}
                          >
                            <div className="font-bold">{n.title}</div>
                            <div className="mt-0.5 text-[11px] opacity-85">{n.message}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="hidden md:flex items-center gap-2">
                {isAdminActive && (
                  <Link to="/admin" className="btn-outline !py-1.5 !px-3 !text-xs border-rose-200 dark:border-rose-900">
                    <Shield className="w-3.5 h-3.5 text-[#FF5A5F]" />
                    {t('nav.admin')}
                  </Link>
                )}
                {(effectiveRole === 'volunteer' || isAdminActive) && (
                  <Link to="/volunteer" className="btn-secondary !py-1.5 !px-3 !text-xs">
                    {t('nav.volunteer')}
                  </Link>
                )}
                <Link to="/dashboard" className="btn-primary !py-1.5 !px-3.5 !text-xs">
                  <UserCheck className="w-3.5 h-3.5" />
                  {t('nav.dashboard')}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  title={t('nav.logout')}
                  className="p-2 rounded-xl border border-[#2F3732] text-[#C8D1CA] dark:text-slate-300 hover:text-red-500 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="hidden md:flex items-center gap-2">
              <Link to="/login" className="btn-outline !py-1.5 !px-3.5 !text-xs">
                {t('nav.login')}
              </Link>
              <Link to="/signup" className="btn-primary !py-1.5 !px-3.5 !text-xs">
                {t('nav.signUp')}
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle Menu"
            className="xl:hidden p-2 rounded-xl border border-neutral-700 bg-[#1F2421] text-[#FBF8F3]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="xl:hidden border-t border-neutral-800 bg-[#141715] px-4 py-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {[
              { to: '/', label: t('nav.home') },
              { to: '/how-it-works', label: t('nav.howItWorks') },
              { to: '/donate', label: t('nav.donateFood') },
              { to: '/find-food', label: t('nav.findFood') },
              ...(platformSettings.community_enabled || isAdminActive ? [{ to: '/community', label: t('nav.community') }] : []),
              { to: '/rewards', label: t('nav.rewards') },
              ...(effectiveRole === 'volunteer' || isAdminActive || !currentUser ? [{ to: '/volunteer', label: t('nav.volunteer') }] : []),
              { to: '/about', label: t('nav.aboutUs') },
              { to: '/contact', label: t('nav.contact') },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2 rounded-xl bg-[#1F2421] text-[#FBF8F3] hover:text-[#C65D32] text-sm font-semibold"
              >
                {item.label}
              </Link>
            ))}
          </div>
          <div className="pt-2 border-t border-[#2F3732] flex gap-2">
            {currentUser ? (
              <>
                <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="btn-primary flex-1 text-center">
                  {t('nav.dashboard')}
                </Link>
                {isAdminActive && (
                  <Link to="/admin" onClick={() => setMobileOpen(false)} className="btn-outline">
                    {t('nav.admin')}
                  </Link>
                )}
                <button type="button" onClick={handleLogout} className="btn-outline text-red-500">
                  {t('nav.logout')}
                </button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-outline flex-1">
                  {t('nav.login')}
                </Link>
                <Link to="/signup" onClick={() => setMobileOpen(false)} className="btn-primary flex-1">
                  {t('nav.signUp')}
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
