import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  LogOut,
  ShieldCheck,
  Ticket,
  UserPlus,
  UserRound,
} from 'lucide-react';
import type {
  Booking,
  Language,
  UserProfile,
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
  getSeatLayout,
} from '../utils/availability';
import {
  DEFAULT_USER_AVATAR_URL,
  PRIMARY_OWNER_EMAIL,
} from '../services/cloudRepository';
import { isFirebaseConfigured, missingFirebaseEnvVars } from '../services/firebase';
import { DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASS } from '../services/repository';

interface ProfileViewProps {
  currentUser: UserProfile | null;
  isAdminUser: boolean;
  bookings: Booking[];
  vehicles: Vehicle[];
  lang: Language;
  t: TranslationStrings;
  onEmailSignIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onEmailRegister: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onGoogleSignIn: () => Promise<{ ok: boolean; error?: string }>;
  onSignOut: () => void;
  onOpenAdminConsole: () => void;
}

const GoogleIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

const STATUS_BADGE: Record<Booking['status'], string> = {
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  Confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Picked Up': 'bg-sky-50 text-sky-700 border-sky-200',
  Completed: 'bg-slate-100 text-slate-600 border-slate-200',
  Cancelled: 'bg-red-50 text-red-700 border-red-200',
};

function formatAuthError(raw: string, lang: Language): string {
  const lower = raw.toLowerCase();
  if (lower.includes('auth/unauthorized-domain')) {
    return lang === 'my'
      ? 'ဤ domain ကို Firebase Authentication → Settings → Authorized domains တွင် ထည့်သွင်းပေးပါ။'
      : 'This domain is not authorized. Add your Vercel or preview domain in Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (lower.includes('auth/operation-not-allowed')) {
    return lang === 'my'
      ? 'Firebase Console → Authentication → Sign-in method တွင် Google / Email-Password ကို ဖွင့်ပေးပါ။'
      : 'Sign-in method is disabled. Enable Email/Password and Google in Firebase Console → Authentication → Sign-in method.';
  }
  if (lower.includes('auth/popup-blocked')) {
    return lang === 'my'
      ? 'ဘရောက်ဇာက Google login popup ကို ပိတ်ထားပါသည်။ Popup ခွင့်ပြုပြီး ပြန်စမ်းပါ။'
      : 'Sign-in popup was blocked by your browser. Allow popups for this site and try again.';
  }
  if (lower.includes('auth/popup-closed-by-user')) {
    return lang === 'my'
      ? 'Google login ပြတင်းပေါက်ကို ပိတ်လိုက်ပါသည်။ ပြန်စမ်းကြည့်ပါ။'
      : 'Google sign-in popup was closed before finishing. Please try again.';
  }
  if (
    lower.includes('auth/invalid-credential') ||
    lower.includes('auth/wrong-password') ||
    lower.includes('auth/user-not-found')
  ) {
    return lang === 'my'
      ? 'အီးမေးလ် သို့မဟုတ် စကားဝှက် မှားနေပါသည်။ အကောင့်အသစ်ဖြစ်ပါက "အကောင့်ဖွင့်" ကို ရွေးပါ။'
      : 'Invalid email or password. If you do not have an account yet, switch to Create Account.';
  }
  if (lower.includes('auth/email-already-in-use')) {
    return lang === 'my'
      ? 'ဤအီးမေးလ်ဖြင့် အကောင့်ဖွင့်ပြီးသား ဖြစ်ပါသည်။ "အကောင့်ဝင်" ကို ရွေးပါ။'
      : 'This email is already registered. Switch to Sign In instead.';
  }
  return raw;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  isAdminUser,
  bookings,
  vehicles,
  lang,
  t,
  onEmailSignIn,
  onEmailRegister,
  onGoogleSignIn,
  onSignOut,
  onOpenAdminConsole,
}) => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const vehicleMap = useMemo(() => {
    const map = new Map<string, Vehicle>();
    for (const v of vehicles) map.set(v.id, v);
    return map;
  }, [vehicles]);

  const myBookings = useMemo(() => {
    if (!currentUser) return [];
    const emailLower = currentUser.email.toLowerCase();
    return bookings
      .filter(
        (b) =>
          b.userId === currentUser.uid ||
          (b.userEmail && b.userEmail.toLowerCase() === emailLower)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [bookings, currentUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!email.trim() || !password) {
      setErrorMsg(
        lang === 'my'
          ? 'အီးမေးလ်နှင့် စကားဝှက် ဖြည့်စွက်ပါ။'
          : 'Please enter both email and password.'
      );
      return;
    }
    if (authMode === 'signup' && password.length < 6) {
      setErrorMsg(
        lang === 'my'
          ? 'စကားဝှက်သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။'
          : 'Password must be at least 6 characters.'
      );
      return;
    }

    setLoading(true);
    try {
      const res =
        authMode === 'signup'
          ? await onEmailRegister(email.trim(), password, displayName.trim())
          : await onEmailSignIn(email.trim(), password);
      if (!res.ok) {
        setErrorMsg(formatAuthError(res.error ?? t.admin.invalidCreds, lang));
      } else {
        setPassword('');
        setAvatarFailed(false);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await onGoogleSignIn();
      if (!res.ok) {
        setErrorMsg(
          formatAuthError(
            res.error ??
              (lang === 'my'
                ? 'Google အကောင့်ဖြင့် ဝင်ရောက်၍ မရပါ။'
                : 'Could not sign in with Google.'),
            lang
          )
        );
      } else {
        setAvatarFailed(false);
      }
    } finally {
      setLoading(false);
    }
  };

  const fillDemoOwner = () => {
    setAuthMode('signin');
    setEmail(DEMO_ADMIN_EMAIL);
    setPassword(DEMO_ADMIN_PASS);
    setErrorMsg('');
  };

  // --- Signed In View ---
  if (currentUser) {
    const avatarSrc = currentUser.photoUrl || DEFAULT_USER_AVATAR_URL;
    const initials = (currentUser.displayName || currentUser.email || 'E')
      .slice(0, 2)
      .toUpperCase();

    return (
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Profile Header Card */}
        <section className="rounded-3xl bg-white border border-slate-200/80 shadow-sm p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="h-16 w-16 rounded-2xl overflow-hidden bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
              {avatarFailed ? (
                <span className="font-display text-lg font-extrabold text-emerald-700">
                  {initials}
                </span>
              ) : (
                <img
                  src={avatarSrc}
                  alt={currentUser.displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-full w-full object-cover"
                />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl font-extrabold text-slate-900 truncate">
                  {currentUser.displayName}
                </h1>
                <span
                  className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                    isAdminUser
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {currentUser.email.toLowerCase() === PRIMARY_OWNER_EMAIL
                    ? 'Owner'
                    : isAdminUser
                      ? 'Admin'
                      : lang === 'my'
                        ? 'ခရီးသည်'
                        : 'Passenger'}
                </span>
              </div>
              <p className="text-sm text-slate-500 truncate mt-0.5">
                {currentUser.email}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                {currentUser.provider === 'google'
                  ? 'Google Account'
                  : currentUser.provider === 'demo'
                    ? 'Local Demo Session'
                    : 'Email Account'}
              </p>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="self-start sm:self-center min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-4 w-4" />
              {t.admin.logoutBtn}
            </button>
          </div>

          {/* Strictly gated Admin Console Entry (visible ONLY to evernewev.app@gmail.com and added admins) */}
          {isAdminUser && (
            <div className="mt-5 pt-5 border-t border-slate-100">
              <button
                type="button"
                onClick={onOpenAdminConsole}
                className="w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-3 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="h-9 w-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                  <div className="text-left min-w-0">
                    <span className="block text-sm font-bold truncate">
                      {lang === 'my' ? 'Admin Console ဖွင့်မည်' : 'Open Admin Console'}
                    </span>
                    <span className="block text-[11px] text-slate-400 truncate">
                      {lang === 'my'
                        ? 'ကားစာရင်း၊ ခရီးစဉ်၊ ဘိုကင်နှင့် Admin အကောင့်များ စီမံရန်'
                        : 'Manage fleet, trips, bookings & admin accounts'}
                    </span>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-emerald-400 shrink-0" />
              </button>
            </div>
          )}
        </section>

        {/* My Bookings List */}
        <section className="rounded-3xl bg-white border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Ticket className="h-4 w-4 text-emerald-600" />
              {lang === 'my' ? 'ကျွန်ုပ်၏ ဘိုကင်များ' : 'My Bookings'}
            </h2>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {myBookings.length}
            </span>
          </div>

          {myBookings.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center">
              <Calendar className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600">
                {lang === 'my'
                  ? 'လက်ရှိ ဘိုကင်မှတ်တမ်း မရှိသေးပါ'
                  : 'No bookings linked to this account yet'}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {lang === 'my'
                  ? 'ထိုင်ခုံ သို့မဟုတ် ကားငှား မှာယူပြီးပါက ဤနေရာတွင် ပေါ်လာပါမည်။'
                  : 'Seat and charter bookings made while signed in will appear here.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {myBookings.map((booking) => {
                const veh = vehicleMap.get(booking.vehicleId);
                const seatsLabel =
                  booking.type === 'charter'
                    ? t.ticket.wholeCar
                    : booking.seatIds
                        .map((id) =>
                          veh
                            ? getSeatLayout(veh.layout).find((s) => s.id === id)?.code ?? id
                            : id
                        )
                        .join(', ');

                return (
                  <div
                    key={booking.id}
                    className="rounded-2xl border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-slate-900">
                          {booking.referenceCode}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${STATUS_BADGE[booking.status]}`}
                        >
                          {booking.status}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900">
                        {getRouteLabel(booking.route, lang)}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {booking.date} · {formatTimeDisplay(booking.time)} ·{' '}
                        {veh?.model ?? booking.vehicleId} · {seatsLabel}
                      </p>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <span className="font-mono text-sm font-extrabold text-emerald-700 tabular-nums">
                        {formatMmk(booking.totalFareMmk)}
                      </span>
                      <span className="block text-[11px] text-slate-400">
                        {booking.paymentMethod}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  // --- Signed Out View (Sign In / Create Account / Google Sign-In) ---
  return (
    <div className="max-w-md mx-auto space-y-4 py-2">
      {missingFirebaseEnvVars.length > 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">
              {lang === 'my'
                ? 'Firebase Config မပြည့်စုံသေးပါ (Local Demo Mode)'
                : 'Firebase Setup Incomplete (Local Demo Mode)'}
            </p>
            <p className="text-amber-800/90 leading-relaxed">
              {lang === 'my'
                ? 'Vercel Environment Variables တွင် အောက်ပါ key များ ထည့်ပါ:'
                : 'Add these missing env vars in Vercel for cloud accounts & sync:'}{' '}
              <span className="font-mono font-semibold">
                {missingFirebaseEnvVars.join(', ')}
              </span>
            </p>
          </div>
        </div>
      )}

      <div className="rounded-3xl bg-white border border-slate-200/80 shadow-sm p-6 sm:p-7 space-y-5">
        <div className="text-center space-y-1.5">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-emerald-50 border border-emerald-200 overflow-hidden flex items-center justify-center">
            <img
              src={DEFAULT_USER_AVATAR_URL}
              alt="Default avatar"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <h1 className="font-display text-xl font-extrabold text-slate-900">
            {authMode === 'signin'
              ? lang === 'my'
                ? 'အကောင့်ဝင်ရောက်ရန်'
                : 'Sign in to Ever New EV'
              : lang === 'my'
                ? 'အကောင့်အသစ် ဖွင့်ရန်'
                : 'Create your account'}
          </h1>
          <p className="text-xs text-slate-500">
            {lang === 'my'
              ? 'ဘိုကင်မှတ်တမ်းများကို သိမ်းဆည်းရန် အကောင့်ဝင်ထားပါ'
              : 'Save your trip history and book faster across devices.'}
          </p>
        </div>

        {/* Google Sign-In Button */}
        <button
          type="button"
          disabled={loading}
          onClick={handleGoogle}
          className="w-full min-h-[46px] flex items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-bold transition-colors cursor-pointer disabled:opacity-60 shadow-2xs"
        >
          <GoogleIcon />
          <span>
            {lang === 'my' ? 'Google အကောင့်ဖြင့် ဝင်ရောက်မည်' : 'Continue with Google'}
          </span>
        </button>

        <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-400">
          <span className="h-px flex-1 bg-slate-200" />
          <span>{lang === 'my' ? 'သို့မဟုတ်' : 'OR'}</span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setAuthMode('signin');
              setErrorMsg('');
            }}
            className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              authMode === 'signin'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <UserRound className="h-3.5 w-3.5" />
            {lang === 'my' ? 'အကောင့်ဝင်' : 'Sign In'}
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('signup');
              setErrorMsg('');
            }}
            className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              authMode === 'signup'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            {lang === 'my' ? 'အကောင့်ဖွင့်' : 'Create Account'}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {authMode === 'signup' && (
            <div>
              <label
                htmlFor="profile-name"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {lang === 'my' ? 'အမည်' : 'Full Name'}
              </label>
              <input
                id="profile-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={lang === 'my' ? 'ဥပမာ - ကိုမင်း' : 'e.g. Ko Min'}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="profile-email"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {t.admin.emailLabel}
            </label>
            <input
              id="profile-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <div>
            <label
              htmlFor="profile-password"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {t.admin.passwordLabel}
            </label>
            <input
              id="profile-password"
              type="password"
              autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer"
          >
            {authMode === 'signin'
              ? t.admin.signInBtn
              : lang === 'my'
                ? 'အကောင့်ဖွင့်မည်'
                : 'Create Account'}
          </button>
        </form>

        {/* Dev/Demo note about replacing weak passwords in production */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 text-[11px] text-slate-600 space-y-1.5 leading-relaxed">
          <p>
            <strong>{lang === 'my' ? 'လုံခြုံရေး မှတ်ချက်:' : 'Dev / Production Note:'}</strong>{' '}
            {lang === 'my'
              ? 'Demo စကားဝှက်များကို လုပ်ငန်းသုံးမတိုင်မီ Firebase Auth တွင် ခိုင်မာသော စကားဝှက်ဖြင့် အစားထိုးပါ။'
              : 'Always replace demo or weak passwords with strong passwords in Firebase Auth before production launch.'}
          </p>
          {!isFirebaseConfigured && (
            <button
              type="button"
              onClick={fillDemoOwner}
              className="font-bold text-emerald-700 hover:underline cursor-pointer"
            >
              {lang === 'my'
                ? `Demo Admin ဖြင့် စမ်းသပ်ရန် (${DEMO_ADMIN_EMAIL})`
                : `Fill Demo Owner (${DEMO_ADMIN_EMAIL} / ${DEMO_ADMIN_PASS})`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
