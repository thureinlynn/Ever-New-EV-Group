import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  KeyRound,
  LogOut,
  Moon,
  Pencil,
  ShieldCheck,
  Sun,
  Ticket,
  UserPlus,
  UserRound,
} from 'lucide-react';
import type {
  Booking,
  BookingStatus,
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
  theme: 'light' | 'dark';
  initialAuthMode?: 'signin' | 'signup';
  authPromptMessage?: string;
  onToggleTheme: (next: 'light' | 'dark') => void;
  onOpenIntro: () => void;
  onEmailSignIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onEmailRegister: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onGoogleSignIn: () => Promise<{ ok: boolean; error?: string }>;
  onUpdateDisplayName: (nextName: string) => Promise<{ ok: boolean; error?: string }>;
  onChangePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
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

const STATUS_BADGE: Record<BookingStatus, string> = {
  Pending:
    'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
  Confirmed:
    'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
  'Picked Up':
    'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/70',
  Completed:
    'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  Cancelled:
    'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/70',
};

const PROGRESS_STEPS: { key: BookingStatus; labelEn: string; labelMy: string }[] = [
  { key: 'Pending', labelEn: 'Pending', labelMy: 'စောင့်ဆိုင်း' },
  { key: 'Confirmed', labelEn: 'Confirmed', labelMy: 'အတည်ပြုပြီး' },
  { key: 'Picked Up', labelEn: 'Picked Up', labelMy: 'ကြိုပြီး' },
  { key: 'Completed', labelEn: 'Completed', labelMy: 'ပြီးဆုံး' },
];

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
  if (lower.includes('auth/requires-recent-login')) {
    return lang === 'my'
      ? 'စကားဝှက်ပြောင်းရန် ပြန်လည်ဝင်ရောက် (Sign out / Sign in) ပြုလုပ်ပေးပါ။'
      : 'For security, please sign out and sign back in before changing your password.';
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
  theme,
  initialAuthMode = 'signin',
  authPromptMessage,
  onToggleTheme,
  onOpenIntro,
  onEmailSignIn,
  onEmailRegister,
  onGoogleSignIn,
  onUpdateDisplayName,
  onChangePassword,
  onSignOut,
  onOpenAdminConsole,
}) => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>(initialAuthMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showDomainCopy, setShowDomainCopy] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [loading, setLoading] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Account settings state (name change & password change)
  const [editName, setEditName] = useState(currentUser?.displayName ?? '');
  const [nameSaving, setNameSaving] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    setAuthMode(initialAuthMode);
  }, [initialAuthMode]);

  useEffect(() => {
    if (currentUser?.displayName) {
      setEditName(currentUser.displayName);
    }
  }, [currentUser?.displayName]);

  const currentHostname =
    typeof window !== 'undefined' ? window.location.hostname : '';

  const copyHostname = async () => {
    if (!currentHostname) return;
    try {
      await navigator.clipboard.writeText(currentHostname);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  const copyBookingRef = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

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

  const activeBooking = useMemo(() => {
    return (
      myBookings.find(
        (b) => b.status === 'Pending' || b.status === 'Confirmed' || b.status === 'Picked Up'
      ) ?? null
    );
  }, [myBookings]);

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
        const rawErr = res.error ?? t.admin.invalidCreds;
        setShowDomainCopy(rawErr.toLowerCase().includes('auth/unauthorized-domain'));
        setErrorMsg(formatAuthError(rawErr, lang));
      } else {
        setShowDomainCopy(false);
        setPassword('');
        setAvatarFailed(false);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg('');
    setShowDomainCopy(false);
    setLoading(true);
    try {
      const res = await onGoogleSignIn();
      if (!res.ok) {
        const rawErr =
          res.error ??
          (lang === 'my'
            ? 'Google အကောင့်ဖြင့် ဝင်ရောက်၍ မရပါ။'
            : 'Could not sign in with Google.');
        setShowDomainCopy(rawErr.toLowerCase().includes('auth/unauthorized-domain'));
        setErrorMsg(formatAuthError(rawErr, lang));
      } else {
        setShowDomainCopy(false);
        setAvatarFailed(false);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameFeedback(null);
    const trimmed = editName.trim();
    if (trimmed.length < 2) {
      setNameFeedback({
        kind: 'err',
        text:
          lang === 'my'
            ? 'အမည်သည် အနည်းဆုံး စာလုံး ၂ လုံး ရှိရပါမည်။'
            : 'Name must be at least 2 characters.',
      });
      return;
    }
    setNameSaving(true);
    try {
      const res = await onUpdateDisplayName(trimmed);
      setNameFeedback(
        res.ok
          ? {
              kind: 'ok',
              text: lang === 'my' ? 'အမည် ပြောင်းလဲပြီးပါပြီ။' : 'Display name updated.',
            }
          : { kind: 'err', text: res.error ?? 'Could not update name.' }
      );
    } finally {
      setNameSaving(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);
    if (!currentPassword || !newPassword) {
      setPwFeedback({
        kind: 'err',
        text:
          lang === 'my'
            ? 'လက်ရှိ စကားဝှက်နှင့် စကားဝှက်အသစ်ကို ဖြည့်ပါ။'
            : 'Enter both current and new password.',
      });
      return;
    }
    if (newPassword.length < 6) {
      setPwFeedback({
        kind: 'err',
        text:
          lang === 'my'
            ? 'စကားဝှက်အသစ်သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။'
            : 'New password must be at least 6 characters.',
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwFeedback({
        kind: 'err',
        text:
          lang === 'my'
            ? 'စကားဝှက်အသစ် နှစ်ခု မတူညီပါ။'
            : 'New passwords do not match.',
      });
      return;
    }
    setPwSaving(true);
    try {
      const res = await onChangePassword(currentPassword, newPassword);
      if (res.ok) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
        setPwFeedback({
          kind: 'ok',
          text:
            lang === 'my'
              ? 'စကားဝှက် ပြောင်းလဲပြီးပါပြီ။'
              : 'Password changed successfully.',
        });
      } else {
        setPwFeedback({
          kind: 'err',
          text: formatAuthError(res.error ?? 'Could not change password.', lang),
        });
      }
    } finally {
      setPwSaving(false);
    }
  };

  const fillDemoOwner = () => {
    setAuthMode('signin');
    setEmail(DEMO_ADMIN_EMAIL);
    setPassword(DEMO_ADMIN_PASS);
    setErrorMsg('');
  };

  const appearanceCard = (
    <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <span className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-amber-400 flex items-center justify-center shrink-0">
          {theme === 'dark' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            {lang === 'my' ? 'မျက်နှာပြင် အရောင် (Theme)' : 'Appearance'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {theme === 'dark'
              ? lang === 'my'
                ? 'Dark Mode အသုံးပြုနေသည်'
                : 'Dark mode enabled'
              : lang === 'my'
                ? 'Light Mode အသုံးပြုနေသည်'
                : 'Light mode enabled'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div
          role="group"
          aria-label="Theme selector"
          className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1"
        >
          <button
            type="button"
            onClick={() => onToggleTheme('light')}
            aria-pressed={theme === 'light'}
            className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-bold interactive-press cursor-pointer ${
              theme === 'light'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            {lang === 'my' ? 'အလင်း' : 'Light'}
          </button>
          <button
            type="button"
            onClick={() => onToggleTheme('dark')}
            aria-pressed={theme === 'dark'}
            className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-bold interactive-press cursor-pointer ${
              theme === 'dark'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            {lang === 'my' ? 'အမှောင်' : 'Dark'}
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenIntro}
          title={lang === 'my' ? 'အသုံးပြုနည်း ပြန်ကြည့်ရန်' : 'How to use guide'}
          className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 text-xs font-bold text-slate-700 dark:text-slate-200 interactive-press cursor-pointer whitespace-nowrap"
        >
          <Compass className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <span className="hidden sm:inline">{lang === 'my' ? 'အသုံးပြုနည်း' : 'Guide'}</span>
        </button>
      </div>
    </section>
  );

  // --- Signed In View ---
  if (currentUser) {
    const avatarSrc = currentUser.photoUrl || DEFAULT_USER_AVATAR_URL;
    const initials = (currentUser.displayName || currentUser.email || 'E')
      .slice(0, 2)
      .toUpperCase();
    const activeVehicle = activeBooking ? vehicleMap.get(activeBooking.vehicleId) : undefined;
    const activeStepIdx = activeBooking
      ? PROGRESS_STEPS.findIndex((s) => s.key === activeBooking.status)
      : -1;
    const activeSeatsLabel = activeBooking
      ? activeBooking.type === 'charter'
        ? t.ticket.wholeCar
        : activeBooking.seatIds
            .map((id) =>
              activeVehicle
                ? getSeatLayout(activeVehicle.layout).find((s) => s.id === id)?.code ?? id
                : id
            )
            .join(', ')
      : '';

    return (
      <div className="max-w-3xl mx-auto space-y-5 animate-view-in">
        {/* Profile Header Card */}
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="h-16 w-16 rounded-2xl overflow-hidden bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
              {avatarFailed ? (
                <span className="font-display text-lg font-extrabold text-emerald-700 dark:text-emerald-400">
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
                <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white truncate">
                  {currentUser.displayName}
                </h1>
                <span
                  className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                    isAdminUser
                      ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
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
              <p className="text-sm text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {currentUser.email}
              </p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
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
              className="self-start sm:self-center min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 interactive-press cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-4 w-4" />
              {t.admin.logoutBtn}
            </button>
          </div>

          {isAdminUser && (
            <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onOpenAdminConsole}
                className="w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 text-white px-4 py-3 interactive-press cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="h-9 w-9 rounded-xl bg-emerald-500/20 dark:bg-white/20 text-emerald-400 dark:text-white flex items-center justify-center shrink-0">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                  <div className="text-left min-w-0">
                    <span className="block text-sm font-bold truncate">
                      {lang === 'my' ? 'Admin Console ဖွင့်မည်' : 'Open Admin Console'}
                    </span>
                    <span className="block text-[11px] text-slate-400 dark:text-emerald-100 truncate">
                      {lang === 'my'
                        ? 'ကားစာရင်း၊ ခရီးစဉ်၊ ဘိုကင်နှင့် Admin အကောင့်များ စီမံရန်'
                        : 'Manage fleet, trips, bookings & admin accounts'}
                    </span>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-emerald-400 dark:text-white shrink-0" />
              </button>
            </div>
          )}
        </section>

        {/* Current Active Booking Status Card */}
        {activeBooking && (
          <section className="rounded-3xl bg-gradient-to-br from-emerald-600 to-emerald-700 dark:from-emerald-700 dark:to-slate-900 border border-emerald-500/40 text-white shadow-md p-5 sm:p-6 space-y-4 animate-card-in">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                  {lang === 'my' ? 'လက်ရှိ ခရီးစဉ် အခြေအနေ' : 'Current Booking Status'}
                </p>
                <h2 className="font-display text-lg sm:text-xl font-extrabold mt-0.5">
                  {getRouteLabel(activeBooking.route, lang)}
                </h2>
                <p className="text-xs text-emerald-100 tabular-nums mt-0.5">
                  {activeBooking.date} · {formatTimeDisplay(activeBooking.time)} ·{' '}
                  {activeVehicle?.model ?? activeBooking.vehicleId} · {activeSeatsLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyBookingRef(activeBooking.referenceCode)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 font-mono text-xs font-bold text-white shrink-0 interactive-press cursor-pointer"
              >
                {copiedRef ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {activeBooking.referenceCode}
              </button>
            </div>

            {/* 4-Step Live Status Progress */}
            <div className="grid grid-cols-4 gap-2 pt-1">
              {PROGRESS_STEPS.map((st, idx) => {
                const done = idx <= activeStepIdx;
                return (
                  <div key={st.key} className="space-y-1.5">
                    <div
                      className={`h-1.5 rounded-full transition-colors ${
                        done ? 'bg-white' : 'bg-white/25'
                      }`}
                    />
                    <p
                      className={`text-[10px] sm:text-[11px] font-bold leading-tight ${
                        done ? 'text-white' : 'text-emerald-200/80'
                      }`}
                    >
                      {lang === 'my' ? st.labelMy : st.labelEn}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/15 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-50">
                <CheckCircle2 className="h-4 w-4" />
                {activeBooking.status} · {activeBooking.paymentMethod}
              </span>
              <span className="font-mono text-base font-extrabold tabular-nums">
                {formatMmk(activeBooking.totalFareMmk)}
              </span>
            </div>
          </section>
        )}

        {/* Appearance / Theme Toggle & Guide */}
        {appearanceCard}

        {/* Account Settings: Name Change & Password Change */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Name Change Card */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 flex flex-col gap-3.5">
            <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Pencil className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {lang === 'my' ? 'အမည် ပြောင်းလဲရန်' : 'Change Display Name'}
            </h2>
            <form onSubmit={handleSaveName} className="flex-1 flex flex-col gap-3">
              <div>
                <label
                  htmlFor="profile-edit-name"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1"
                >
                  {lang === 'my' ? 'အမည်အသစ်' : 'Full Name'}
                </label>
                <input
                  id="profile-edit-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50 transition-colors"
                />
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {lang === 'my'
                  ? 'ဤအမည်ကို သင့်အကောင့်နှင့် နောက်လာမည့် ဘိုကင်များတွင် ပြသပေးပါမည်။'
                  : 'Shown on your profile and pre-filled automatically for future seat and charter bookings.'}
              </p>

              {nameFeedback && (
                <p
                  role="status"
                  className={`text-xs font-semibold ${
                    nameFeedback.kind === 'ok'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {nameFeedback.text}
                </p>
              )}

              <button
                type="submit"
                disabled={nameSaving}
                className="mt-auto w-full min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold interactive-press cursor-pointer"
              >
                {nameSaving
                  ? lang === 'my'
                    ? 'သိမ်းဆည်းနေသည်...'
                    : 'Saving...'
                  : lang === 'my'
                    ? 'အမည် သိမ်းဆည်းမည်'
                    : 'Save Name'}
              </button>
            </form>
          </section>

          {/* Password Change Card */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 space-y-3.5">
            <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {lang === 'my' ? 'စကားဝှက် ပြောင်းလဲရန်' : 'Change Password'}
            </h2>

            {currentUser.provider === 'google' ? (
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 p-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {lang === 'my'
                  ? 'Google အကောင့်ဖြင့် ဝင်ရောက်ထားသောကြောင့် စကားဝှက်ကို Google Account ဆက်တင်မှသာ စီမံနိုင်ပါသည်။'
                  : 'You signed in with Google. Manage your password directly through your Google Account settings.'}
              </div>
            ) : (
              <form onSubmit={handleSavePassword} className="space-y-2.5">
                <input
                  type="password"
                  aria-label="Current password"
                  placeholder={lang === 'my' ? 'လက်ရှိ စကားဝှက်' : 'Current password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50 transition-colors"
                />
                <input
                  type="password"
                  aria-label="New password"
                  placeholder={
                    lang === 'my' ? 'စကားဝှက်အသစ် (အနည်းဆုံး ၆ လုံး)' : 'New password (min 6 chars)'
                  }
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50 transition-colors"
                />
                <input
                  type="password"
                  aria-label="Confirm new password"
                  placeholder={lang === 'my' ? 'စကားဝှက်အသစ် အတည်ပြုပါ' : 'Confirm new password'}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50 transition-colors"
                />

                {pwFeedback && (
                  <p
                    role="status"
                    className={`text-xs font-semibold ${
                      pwFeedback.kind === 'ok'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {pwFeedback.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={pwSaving}
                  className="w-full min-h-[42px] rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold interactive-press cursor-pointer"
                >
                  {pwSaving
                    ? lang === 'my'
                      ? 'ပြောင်းလဲနေသည်...'
                      : 'Updating...'
                    : lang === 'my'
                      ? 'စကားဝှက် ပြောင်းမည်'
                      : 'Update Password'}
                </button>
              </form>
            )}
          </section>
        </div>

        {/* My Bookings History List */}
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Ticket className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {lang === 'my' ? 'ကျွန်ုပ်၏ ဘိုကင်များ' : 'My Bookings'}
            </h2>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {myBookings.length}
            </span>
          </div>

          {myBookings.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center">
              <Calendar className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                {lang === 'my'
                  ? 'လက်ရှိ ဘိုကင်မှတ်တမ်း မရှိသေးပါ'
                  : 'No bookings linked to this account yet'}
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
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
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 interactive-card"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                          {booking.referenceCode}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${STATUS_BADGE[booking.status]}`}
                        >
                          {booking.status}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {getRouteLabel(booking.route, lang)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {booking.date} · {formatTimeDisplay(booking.time)} ·{' '}
                        {veh?.model ?? booking.vehicleId} · {seatsLabel}
                      </p>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <span className="font-mono text-sm font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatMmk(booking.totalFareMmk)}
                      </span>
                      <span className="block text-[11px] text-slate-400 dark:text-slate-500">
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
    <div className="max-w-md mx-auto space-y-4 py-2 animate-view-in">
      {authPromptMessage && (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5 animate-panel-in">
          <UserPlus className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{authPromptMessage}</span>
        </div>
      )}

      {missingFirebaseEnvVars.length > 0 && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">
              {lang === 'my'
                ? 'Firebase Config မပြည့်စုံသေးပါ (Local Demo Mode)'
                : 'Firebase Setup Incomplete (Local Demo Mode)'}
            </p>
            <p className="text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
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

      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm p-6 sm:p-7 space-y-5">
        <div className="text-center space-y-1.5">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 overflow-hidden flex items-center justify-center">
            <img
              src={DEFAULT_USER_AVATAR_URL}
              alt="Default avatar"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            {authMode === 'signin'
              ? lang === 'my'
                ? 'အကောင့်ဝင်ရောက်ရန်'
                : 'Sign in to Ever New EV'
              : lang === 'my'
                ? 'အကောင့်အသစ် ဖွင့်ရန်'
                : 'Create your account'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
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
          className="w-full min-h-[46px] flex items-center justify-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-bold interactive-press cursor-pointer disabled:opacity-60 shadow-2xs"
        >
          <GoogleIcon />
          <span>
            {lang === 'my' ? 'Google အကောင့်ဖြင့် ဝင်ရောက်မည်' : 'Continue with Google'}
          </span>
        </button>

        <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
          <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          <span>{lang === 'my' ? 'သို့မဟုတ်' : 'OR'}</span>
          <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setAuthMode('signin');
              setErrorMsg('');
            }}
            className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold interactive-press cursor-pointer ${
              authMode === 'signin'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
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
            className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold interactive-press cursor-pointer ${
              authMode === 'signup'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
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
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                {lang === 'my' ? 'အမည်' : 'Full Name'}
              </label>
              <input
                id="profile-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={lang === 'my' ? 'ဥပမာ - ကိုမင်း' : 'e.g. Ko Min'}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50 transition-colors"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="profile-email"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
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
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50 transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="profile-password"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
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
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50 transition-colors"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300 space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              {showDomainCopy && currentHostname && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-slate-900 border border-red-200/80 dark:border-red-800 px-2.5 py-1.5">
                  <code className="font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate">
                    {currentHostname}
                  </code>
                  <button
                    type="button"
                    onClick={copyHostname}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 px-2 py-1 text-[10px] font-bold text-white shrink-0 cursor-pointer"
                  >
                    {copiedDomain ? (
                      <>
                        <Check className="h-3 w-3" />
                        {t.ticket.copied}
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        {t.ticket.copyBtn}
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold interactive-press cursor-pointer"
          >
            {authMode === 'signin'
              ? t.admin.signInBtn
              : lang === 'my'
                ? 'အကောင့်ဖွင့်မည်'
                : 'Create Account'}
          </button>
        </form>

        <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-3 text-[11px] text-slate-600 dark:text-slate-400 space-y-1.5 leading-relaxed">
          <p>
            <strong className="text-slate-800 dark:text-slate-200">
              {lang === 'my' ? 'လုံခြုံရေး မှတ်ချက်:' : 'Dev / Production Note:'}
            </strong>{' '}
            {lang === 'my'
              ? 'Demo စကားဝှက်များကို လုပ်ငန်းသုံးမတိုင်မီ Firebase Auth တွင် ခိုင်မာသော စကားဝှက်ဖြင့် အစားထိုးပါ။'
              : 'Always replace demo or weak passwords with strong passwords in Firebase Auth before production launch.'}
          </p>
          {!isFirebaseConfigured && (
            <button
              type="button"
              onClick={fillDemoOwner}
              className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {lang === 'my'
                ? `Demo Admin ဖြင့် စမ်းသပ်ရန် (${DEMO_ADMIN_EMAIL})`
                : `Fill Demo Owner (${DEMO_ADMIN_EMAIL} / ${DEMO_ADMIN_PASS})`}
            </button>
          )}
        </div>
      </div>

      {/* Theme toggle & Guide also accessible before signing in */}
      {appearanceCard}
    </div>
  );
};
