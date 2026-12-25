import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { CheckCircle2, KeyRound, MailCheck, ShieldAlert, UserPlus } from 'lucide-react';
import { Logo } from '../components/Logo';
import { useApp } from '../context/AppContext';
import { SUPPORTED_LANGUAGES } from '../i18n/translations';
import type { Language, PublicUserRole } from '../types';

const PUBLIC_ROLES: { value: PublicUserRole; labelKey: string }[] = [
  { value: 'restaurant', labelKey: 'role.restaurant' },
  { value: 'hotel', labelKey: 'role.hotel' },
  { value: 'ngo', labelKey: 'role.ngo' },
  { value: 'volunteer', labelKey: 'role.volunteer' },
  { value: 'individual_donor', labelKey: 'role.individual_donor' },
  { value: 'recipient', labelKey: 'role.recipient' },
];

const GoogleButton: React.FC<{ onClick: () => void; label: string }> = ({ onClick, label }) => (
  <button type="button" onClick={onClick} className="btn-outline w-full">
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.25-.95 2.31-2.02 3.02l3.27 2.54c1.91-1.76 3.01-4.35 3.01-7.43 0-.71-.06-1.4-.18-2.03H12z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.97-.9 6.63-2.43l-3.27-2.54c-.9.6-2.05.96-3.36.96-2.58 0-4.77-1.74-5.55-4.08H3.07v2.62A9.99 9.99 0 0 0 12 22z"
      />
      <path
        fill="#4A90E2"
        d="M6.45 13.91A5.98 5.98 0 0 1 6.13 12c0-.66.11-1.31.32-1.91V7.47H3.07A9.99 9.99 0 0 0 2 12c0 1.61.39 3.14 1.07 4.53l3.38-2.62z"
      />
      <path
        fill="#FBBC05"
        d="M12 6.01c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.96 3.01 14.7 2 12 2A9.99 9.99 0 0 0 3.07 7.47l3.38 2.62C7.23 7.75 9.42 6.01 12 6.01z"
      />
    </svg>
    <span>{label}</span>
  </button>
);

export const LoginPage: React.FC = () => {
  const { t, signIn, signInWithGoogle, sendPasswordReset, isLiveBackend, users, switchDemoUser, currentUser } = useApp();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (currentUser) {
    return <Navigate to={currentUser.role === 'admin' ? '/admin' : '/dashboard'} replace />;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfo(null);
    const res = await signIn(email, password);
    setLoading(false);
    if (res.error) setError(res.error);
    else navigate('/dashboard');
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await sendPasswordReset(email);
    setLoading(false);
    if (res.error) setError(res.error);
    else setInfo(res.message ?? 'Reset instructions sent.');
  };

  const handleGoogle = async () => {
    setError(null);
    const res = await signInWithGoogle();
    if (res.error) setError(res.error);
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 space-y-6">
      <div className="foodloop-card p-6 sm:p-8 space-y-5">
        <div className="text-center space-y-2">
          <div className="flex justify-center"><Logo size="md" showText={false} /></div>
          <h1 className="text-2xl font-extrabold text-[#20251F] dark:text-[#FBF8F3]">
            {forgotMode ? t('auth.forgotPassword') : t('auth.loginTitle')}
          </h1>
          <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">{t('auth.loginSub')}</p>
        </div>

        {forgotMode ? (
          <form onSubmit={handleForgot} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.email')}</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
                placeholder="you@example.in"
              />
            </div>
            {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
            {info && <p className="text-xs font-semibold text-[#143D2B] dark:text-[#DCE7DF]">{info}</p>}
            <button type="submit" disabled={loading} className="btn-primary w-full">
              <KeyRound className="w-4 h-4" /> Send Reset Link
            </button>
            <button type="button" onClick={() => setForgotMode(false)} className="btn-outline w-full !text-xs">
              Back to Login
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <GoogleButton onClick={handleGoogle} label={t('auth.googleLogin')} />

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-[#E4DACE] dark:border-[#2F3732] dark:border-slate-800" />
              <span className="shrink mx-3 text-[11px] font-semibold uppercase text-[#626E64] dark:text-[#96A299]">or email</span>
              <div className="flex-grow border-t border-[#E4DACE] dark:border-[#2F3732] dark:border-slate-800" />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.email')}</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
                placeholder="kitchen@rajeshwarispice.in"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold">{t('auth.password')}</label>
                <button
                  type="button"
                  onClick={() => setForgotMode(true)}
                  className="text-xs font-semibold text-[#C65D32] hover:underline"
                >
                  {t('auth.forgotPassword')}
                </button>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-field"
                placeholder="••••••••"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-[#C65D32]/20 p-3 text-xs font-semibold text-rose-700 dark:text-[#1B221E]">
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? t('common.loading') : t('nav.login')}
            </button>
          </form>
        )}

        <p className="text-center text-xs text-[#525E55] dark:text-[#AAB5AD]">
          New to FoodLoop?{' '}
          <Link to="/signup" className="font-bold text-[#C65D32] hover:underline">
            {t('nav.signUp')}
          </Link>
        </p>
      </div>

      {!isLiveBackend && (
        <div className="foodloop-card p-5 space-y-3 border-amber-200 dark:border-amber-900">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-300">
            <ShieldAlert className="w-4 h-4" />
            Demo Preview Quick Personas (Sample Data)
          </div>
          <div className="grid grid-cols-2 gap-2">
            {users.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  switchDemoUser(u.id);
                  navigate(u.role === 'admin' ? '/admin' : u.role === 'volunteer' ? '/volunteer' : '/dashboard');
                }}
                className="rounded-xl border border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] p-2 text-start hover:border-[#C65D32] transition-colors cursor-pointer"
              >
                <div className="text-xs font-bold text-[#20251F] dark:text-[#FBF8F3] truncate">{u.full_name}</div>
                <div className="text-[10px] font-semibold uppercase text-[#C65D32]">{t(`role.${u.role}`)}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const SignUpPage: React.FC = () => {
  const { t, signUp, signInWithGoogle, language, currentUser } = useApp();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91 ');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<PublicUserRole>('restaurant');
  const [location, setLocation] = useState('');
  const [city, setCity] = useState('');
  const [orgName, setOrgName] = useState('');
  const [fssaiOrReg, setFssaiOrReg] = useState('');
  const [langPref, setLangPref] = useState<Language>(language);

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (currentUser) {
    return <Navigate to={currentUser.role === 'admin' ? '/admin' : '/dashboard'} replace />;
  }

  const isOrgRole = role === 'restaurant' || role === 'hotel' || role === 'ngo';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await signUp({
      fullName,
      email,
      phone,
      password,
      role,
      location,
      city,
      organisationName: isOrgRole ? orgName || fullName : undefined,
      fssaiOrRegNo: isOrgRole ? fssaiOrReg : undefined,
      languagePreference: langPref,
    });
    setLoading(false);
    if (res.error) setError(res.error);
    else {
      setSuccessMsg(res.message ?? 'Registered!');
      if (!res.requiresEmailVerification) {
        setTimeout(() => navigate('/dashboard'), 1000);
      }
    }
  };

  const handleGoogleSignUp = async () => {
    setError(null);
    const res = await signInWithGoogle();
    if (res.error) setError(res.error);
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="foodloop-card p-6 sm:p-8 space-y-5">
        <div className="space-y-2">
          <Logo size="md" />
          <h1 className="text-2xl font-extrabold text-[#20251F] dark:text-[#FBF8F3]">{t('auth.signupTitle')}</h1>
          <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">{t('auth.signupSub')}</p>
        </div>

        <GoogleButton onClick={handleGoogleSignUp} label={t('auth.googleLogin')} />

        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-[#E4DACE] dark:border-[#2F3732] dark:border-slate-800" />
          <span className="shrink mx-3 text-[11px] font-semibold uppercase text-[#626E64] dark:text-[#96A299]">or register with email</span>
          <div className="flex-grow border-t border-[#E4DACE] dark:border-[#2F3732] dark:border-slate-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.role')}</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as PublicUserRole)}
                className="input-field"
              >
                {PUBLIC_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>{t(r.labelKey)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.languagePref')}</label>
              <select
                value={langPref}
                onChange={(e) => setLangPref(e.target.value as Language)}
                className="input-field"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.nativeName} ({l.englishName})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.fullName')}</label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="input-field"
                placeholder="e.g., Rohan Kulkarni"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.phone')}</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="input-field"
                placeholder="+91 98200 11223"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.email')}</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
                placeholder="name@domain.in"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.password')}</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-field"
                placeholder="Min 6 characters"
              />
            </div>
          </div>

          {isOrgRole && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl bg-[#FBF8F3] dark:bg-slate-800/50 p-4 border border-rose-100 dark:border-slate-700">
              <div>
                <label className="block text-xs font-semibold mb-1">{t('auth.orgName')}</label>
                <input
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="input-field"
                  placeholder="Organisation Name"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('auth.fssai')}</label>
                <input
                  type="text"
                  value={fssaiOrReg}
                  onChange={(e) => setFssaiOrReg(e.target.value)}
                  className="input-field"
                  placeholder="14-digit FSSAI / NGO ID"
                />
              </div>
              <p className="sm:col-span-2 text-[11px] text-amber-700 dark:text-amber-300 font-medium">
                Note: Restaurants, Hotels, and NGOs are reviewed by Super Admin before posting or requesting food.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.city')}</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="input-field"
                placeholder="Mumbai / Pune / Bengaluru"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.location')}</label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="input-field"
                placeholder="Locality / Street / Landmark"
              />
            </div>
          </div>

          <div className="flex items-start gap-2 text-[11px] text-[#525E55] dark:text-[#AAB5AD]">
            <MailCheck className="w-4 h-4 text-[#143D2B] dark:text-[#DCE7DF] shrink-0 mt-0.5" />
            <span>{t('auth.emailVerifyNote')}</span>
          </div>

          {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
          {successMsg && <p className="text-xs font-semibold text-[#143D2B] dark:text-[#DCE7DF]">{successMsg}</p>}

          <button type="submit" disabled={loading} className="btn-primary w-full">
            <UserPlus className="w-4 h-4" />
            {loading ? t('common.loading') : t('nav.signUp')}
          </button>
        </form>
      </div>
    </div>
  );
};

export const CompleteProfilePage: React.FC = () => {
  const { t, currentUser, completeInitialProfile, language } = useApp();
  const navigate = useNavigate();

  const [role, setRole] = useState<PublicUserRole | ''>('');
  const [fullName, setFullName] = useState(currentUser?.full_name || '');
  const [phone, setPhone] = useState(currentUser?.phone || '+91 ');
  const [city, setCity] = useState(currentUser?.city || '');
  const [location, setLocation] = useState(currentUser?.location || '');
  const [langPref, setLangPref] = useState<Language>(language);
  const [orgName, setOrgName] = useState('');
  const [fssaiOrReg, setFssaiOrReg] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!currentUser) return <Navigate to="/login" replace />;
  if (currentUser.role === 'admin' || currentUser.onboarding_completed !== false) {
    return <Navigate to="/dashboard" replace />;
  }

  const isOrgRole = role === 'restaurant' || role === 'hotel' || role === 'ngo';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!role) {
      setError('Please select your account role before continuing.');
      return;
    }
    setSaving(true);
    setError(null);
    const res = await completeInitialProfile({
      role,
      fullName,
      phone,
      city,
      location,
      languagePreference: langPref,
      organisationName: isOrgRole ? orgName || fullName : undefined,
      fssaiOrRegNo: isOrgRole ? fssaiOrReg : undefined,
    });
    setSaving(false);
    if (res.error) setError(res.error);
    else navigate(role === 'volunteer' ? '/volunteer' : '/dashboard');
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="foodloop-card p-6 sm:p-8 space-y-5">
        <div className="space-y-2">
          <Logo size="md" />
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#143D2B] px-3 py-1 text-xs font-bold text-[#DCE7DF]">
            <CheckCircle2 className="w-3.5 h-3.5" /> Complete Your Profile
          </div>
          <h1 className="text-2xl font-extrabold text-[#20251F] dark:text-[#FBF8F3]">
            Welcome to FoodLoop, {currentUser.full_name}!
          </h1>
          <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
            Choose your account role and location so we unlock the right dashboard and permissions.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.role')}</label>
              <select
                required
                value={role}
                onChange={(e) => setRole(e.target.value as PublicUserRole | '')}
                className="input-field"
              >
                <option value="">-- Select your role --</option>
                {PUBLIC_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>{t(r.labelKey)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.languagePref')}</label>
              <select
                value={langPref}
                onChange={(e) => setLangPref(e.target.value as Language)}
                className="input-field"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.nativeName}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.fullName')}</label>
              <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="input-field" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.phone')}</label>
              <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} className="input-field" />
            </div>
          </div>

          {isOrgRole && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl bg-[#FBF8F3] dark:bg-slate-800/50 p-4 border border-rose-100 dark:border-slate-700">
              <div>
                <label className="block text-xs font-semibold mb-1">{t('auth.orgName')}</label>
                <input type="text" required value={orgName} onChange={(e) => setOrgName(e.target.value)} className="input-field" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('auth.fssai')}</label>
                <input type="text" value={fssaiOrReg} onChange={(e) => setFssaiOrReg(e.target.value)} className="input-field" />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.city')}</label>
              <input type="text" required value={city} onChange={(e) => setCity(e.target.value)} className="input-field" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('auth.location')}</label>
              <input type="text" required value={location} onChange={(e) => setLocation(e.target.value)} className="input-field" />
            </div>
          </div>

          {error && <p className="text-xs font-bold text-rose-600">{error}</p>}
          <button type="submit" disabled={saving} className="btn-primary w-full">
            {saving ? t('common.loading') : 'Save & Continue to Dashboard'}
          </button>
        </form>
      </div>
    </div>
  );
};
