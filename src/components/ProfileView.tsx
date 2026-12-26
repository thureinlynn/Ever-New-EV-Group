import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronRight,
  Compass,
  Copy,
  Globe,
  KeyRound,
  LogOut,
  Moon,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Sun,
  Ticket,
  UserPlus,
  UserRound,
} from 'lucide-react';
import type {
  Booking,
  Language,
  UserProfile,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  DEFAULT_USER_AVATAR_URL,
  PRIMARY_OWNER_EMAIL,
} from '../services/cloudRepository';
import { resolveProfileAvatarUrl } from '../constants/brand';
import { isFirebaseConfigured, missingFirebaseEnvVars } from '../services/firebase';
import { DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASS } from '../services/repository';

interface ProfileViewProps {
  currentUser: UserProfile | null;
  isAdminUser: boolean;
  bookings: Booking[];
  lang: Language;
  t: TranslationStrings;
  theme: 'light' | 'dark';
  initialAuthMode?: 'signin' | 'signup';
  authPromptMessage?: string;
  onToggleTheme: (next: 'light' | 'dark') => void;
  onToggleLang: () => void;
  onOpenIntro: () => void;
  onEmailSignIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onEmailRegister: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onGoogleSignIn: () => Promise<{ ok: boolean; error?: string }>;
  onSendPasswordReset?: (email: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateDisplayName: (nextName: string) => Promise<{ ok: boolean; error?: string }>;
  onChangePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onSignOut: () => void;
  onOpenAdminConsole: () => void;
  onOpenOrders: () => void;
  appBuildId?: string;
  updateAvailable?: boolean;
  isCheckingUpdate?: boolean;
  isUpdatingApp?: boolean;
  updateCheckResult?: 'idle' | 'up-to-date' | 'update-available' | 'offline';
  onCheckForUpdate?: () => void;
  onApplyAppUpdate?: () => void;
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

const INPUT_CLASS =
  'w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F6FA] dark:bg-slate-800 px-3.5 text-[#1E2538] dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/30 transition-colors';

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  isAdminUser,
  bookings,
  lang,
  t,
  theme,
  initialAuthMode = 'signin',
  authPromptMessage,
  onToggleTheme,
  onToggleLang,
  onOpenIntro,
  onEmailSignIn,
  onEmailRegister,
  onGoogleSignIn,
  onSendPasswordReset,
  onUpdateDisplayName,
  onChangePassword,
  onSignOut,
  onOpenAdminConsole,
  onOpenOrders,
  appBuildId = 'dev',
  updateAvailable = false,
  isCheckingUpdate = false,
  isUpdatingApp = false,
  updateCheckResult = 'idle',
  onCheckForUpdate,
  onApplyAppUpdate,
}) => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>(initialAuthMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [resetMsg, setResetMsg] = useState('');
  const [resettingPw, setResettingPw] = useState(false);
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

  const activeBookingsList = useMemo(
    () =>
      myBookings.filter(
        (b) => b.status === 'Pending' || b.status === 'Confirmed' || b.status === 'Picked Up'
      ),
    [myBookings]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setResetMsg('');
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

  const handleForgotPassword = async () => {
    if (!onSendPasswordReset) return;
    setErrorMsg('');
    setResetMsg('');
    if (!email.trim()) {
      setErrorMsg(
        lang === 'my'
          ? 'စကားဝှက်ပြန်လည်သတ်မှတ်ရန် အီးမေးလ်ကို အရင်ဖြည့်စွက်ပါ။'
          : 'Enter your email address above first to receive a password reset link.'
      );
      return;
    }
    setResettingPw(true);
    try {
      const res = await onSendPasswordReset(email.trim());
      if (!res.ok) {
        setErrorMsg(formatAuthError(res.error ?? 'Could not send reset email.', lang));
      } else {
        setResetMsg(
          lang === 'my'
            ? `${email.trim()} ထံ စကားဝှက်ပြန်လည်သတ်မှတ်ရန် လင့်ခ်ပေးပို့ပြီးပါပြီ (Spam/Junk ဖိုင်တွဲကိုလည်း စစ်ဆေးပါ)။`
            : `If an account exists for ${email.trim()}, a password reset email has been sent. Please check your inbox and spam folder.`
        );
      }
    } finally {
      setResettingPw(false);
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

  const paidBookingsCount = useMemo(
    () => myBookings.filter((b) => b.paymentStatus === 'paid').length,
    [myBookings]
  );

  const appearanceCard = (
    <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-[0_10px_28px_-14px_rgba(15,23,42,0.09)] p-4 sm:p-5 space-y-3.5">
      {/* Theme + Guide row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="h-10 w-10 rounded-full bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center shrink-0">
            {theme === 'dark' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-extrabold text-[#1E2538] dark:text-slate-100">
              {lang === 'my' ? 'မျက်နှာပြင် အရောင်နှင့် ဘာသာစကား' : 'Appearance & Language'}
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
            className="inline-flex items-center gap-1 rounded-xl bg-[#F5F6FA] dark:bg-slate-800 p-1"
          >
            <button
              type="button"
              onClick={() => onToggleTheme('light')}
              aria-pressed={theme === 'light'}
              className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold interactive-press cursor-pointer ${
                theme === 'light'
                  ? 'bg-[#FFCE00] text-[#1E2538] shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#1E2538] dark:hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              {lang === 'my' ? 'အလင်း' : 'Light'}
            </button>
            <button
              type="button"
              onClick={() => onToggleTheme('dark')}
              aria-pressed={theme === 'dark'}
              className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold interactive-press cursor-pointer ${
                theme === 'dark'
                  ? 'bg-[#1E2538] dark:bg-[#FFCE00] text-[#FFCE00] dark:text-[#1E2538] shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#1E2538] dark:hover:text-white'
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
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-[#FFF6CC]/60 dark:hover:bg-slate-700 px-3 text-xs font-bold text-[#1E2538] dark:text-slate-200 interactive-press cursor-pointer whitespace-nowrap"
          >
            <Compass className="h-4 w-4 text-[#F59E0B] dark:text-[#FFCE00]" />
            <span className="hidden sm:inline">{lang === 'my' ? 'အသုံးပြုနည်း' : 'Guide'}</span>
          </button>
        </div>
      </div>

      {/* Moved Language Switcher from Header into Profile */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-8 w-8 rounded-full bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center shrink-0">
            <Globe className="h-4 w-4" />
          </span>
          <span className="text-xs font-bold text-[#1E2538] dark:text-slate-200">
            {lang === 'my' ? 'ဘာသာစကား (Language)' : 'App Language'}
          </span>
        </div>

        <div
          role="group"
          aria-label="Language selector"
          className="inline-flex items-center gap-1 rounded-xl bg-[#F5F6FA] dark:bg-slate-800 p-1 shrink-0"
        >
          <button
            type="button"
            onClick={() => {
              if (lang !== 'my') onToggleLang();
            }}
            aria-pressed={lang === 'my'}
            className={`min-h-[34px] rounded-lg px-3 text-xs font-extrabold interactive-press cursor-pointer ${
              lang === 'my'
                ? 'bg-[#1E2538] dark:bg-[#FFCE00] text-white dark:text-[#1E2538] shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-[#1E2538] dark:hover:text-white'
            }`}
          >
            မြန်မာ (MM)
          </button>
          <button
            type="button"
            onClick={() => {
              if (lang !== 'en') onToggleLang();
            }}
            aria-pressed={lang === 'en'}
            className={`min-h-[34px] rounded-lg px-3 text-xs font-extrabold interactive-press cursor-pointer ${
              lang === 'en'
                ? 'bg-[#FFCE00] text-[#1E2538] shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-[#1E2538] dark:hover:text-white'
            }`}
          >
            English (EN)
          </button>
        </div>
      </div>

      {/* App Version & One-Tap Update / Cache Refresh Row */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-8 w-8 rounded-full bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center shrink-0">
            <RefreshCw className={`h-4 w-4 ${isCheckingUpdate || isUpdatingApp ? 'animate-spin' : ''}`} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#1E2538] dark:text-slate-200 flex items-center gap-1.5">
              <span>{lang === 'my' ? 'App ဗားရှင်း' : 'App Version'}</span>
              <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                {appBuildId}
              </span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {updateAvailable
                ? lang === 'my'
                  ? 'ဗားရှင်းအသစ် ရရှိပါပြီ'
                  : 'New version ready to load'
                : updateCheckResult === 'up-to-date'
                  ? lang === 'my'
                    ? 'နောက်ဆုံးဗားရှင်း ဖြစ်နေပါသည်'
                    : 'You are on the latest version'
                  : updateCheckResult === 'offline'
                    ? lang === 'my'
                      ? 'အင်တာနက် ချိတ်ဆက်ထားခြင်း မရှိပါ'
                      : 'Offline — reconnect to check updates'
                    : lang === 'my'
                      ? 'Cache ရှင်းပြီး နောက်ဆုံးဗားရှင်း ပြန်ယူနိုင်သည်'
                      : 'Check for latest release & refresh cache'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {updateAvailable && onApplyAppUpdate ? (
            <button
              type="button"
              disabled={isUpdatingApp}
              onClick={onApplyAppUpdate}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-[#FFCE00] hover:bg-[#FFD93B] disabled:opacity-60 px-3 text-xs font-extrabold text-[#1E2538] interactive-press cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isUpdatingApp ? 'animate-spin' : ''}`} />
              {lang === 'my' ? 'အပ်ဒိတ်လုပ်မည်' : 'Update Now'}
            </button>
          ) : (
            onCheckForUpdate && (
              <button
                type="button"
                disabled={isCheckingUpdate || isUpdatingApp}
                onClick={onCheckForUpdate}
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-[#FFF6CC]/60 dark:hover:bg-slate-700 disabled:opacity-60 px-3 text-xs font-bold text-[#1E2538] dark:text-slate-200 interactive-press cursor-pointer"
              >
                {lang === 'my' ? 'အပ်ဒိတ် စစ်မည်' : 'Check Updates'}
              </button>
            )
          )}
          {onApplyAppUpdate && (
            <button
              type="button"
              disabled={isUpdatingApp}
              onClick={onApplyAppUpdate}
              title={lang === 'my' ? 'Cache ရှင်းပြီး Reload လုပ်မည်' : 'Clear cache & reload app'}
              className="min-h-[34px] inline-flex items-center rounded-lg bg-[#F5F6FA] dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 px-3 text-xs font-bold text-slate-700 dark:text-slate-300 interactive-press cursor-pointer"
            >
              {lang === 'my' ? 'ပြန်လည်တင်' : 'Refresh'}
            </button>
          )}
        </div>
      </div>
    </section>
  );

  // --- Signed In View ---
  if (currentUser) {
    const avatarSrc = resolveProfileAvatarUrl(currentUser.photoUrl);
    const initials = (currentUser.displayName || currentUser.email || 'E')
      .slice(0, 2)
      .toUpperCase();

    return (
      <div className="max-w-3xl mx-auto space-y-5 animate-view-in">
        {/* Taxi UI Kit Golden Hero Profile Header + 3 Quick Stats */}
        <section className="rounded-3xl bg-[#FFCE00] text-[#1E2538] dark:bg-gradient-to-br dark:from-[#1E2538] dark:to-[#111827] dark:text-white border border-[#E5B800]/40 dark:border-slate-800 shadow-[0_14px_34px_-12px_rgba(30,37,56,0.2)] overflow-hidden">
          <div className="p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="relative h-16 w-16 sm:h-[72px] sm:w-[72px] aspect-square p-0 rounded-full overflow-hidden bg-[#1E2538] dark:bg-slate-800 ring-[3px] ring-white/90 dark:ring-[#FFCE00] shadow-md flex items-center justify-center shrink-0">
                {avatarFailed ? (
                  <span className="font-display text-lg font-extrabold text-[#FFCE00]">
                    {initials}
                  </span>
                ) : (
                  <img
                    src={avatarSrc}
                    alt={currentUser.displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="block h-full w-full rounded-full object-cover object-center"
                  />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-xl font-extrabold truncate">
                    {currentUser.displayName}
                  </h1>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                      isAdminUser
                        ? 'bg-[#1E2538] text-[#FFCE00] dark:bg-[#FFCE00] dark:text-[#1E2538]'
                        : 'bg-white/75 text-[#1E2538] dark:bg-slate-800 dark:text-[#FFCE00]'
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
                <p className="text-sm text-[#1E2538]/80 dark:text-slate-300 truncate mt-0.5 font-medium">
                  {currentUser.email}
                </p>
                <p className="text-[11px] text-[#1E2538]/65 dark:text-slate-400 mt-0.5">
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
                className="self-start sm:self-center min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1E2538] hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border dark:border-slate-600/80 px-3.5 py-2 text-xs font-bold text-white interactive-press cursor-pointer whitespace-nowrap shadow-xs"
              >
                <LogOut className="h-4 w-4 text-[#FFCE00]" />
                {t.admin.logoutBtn}
              </button>
            </div>

            {/* 3 Quick Stats Row (UI Kit Martha Banks style) */}
            <div className="grid grid-cols-3 gap-2.5 pt-4 border-t border-[#1E2538]/15 dark:border-white/10">
              <div className="rounded-2xl bg-white/45 dark:bg-white/5 px-3 py-2.5 text-center">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E2538]/70 dark:text-slate-400">
                  {lang === 'my' ? 'စုစုပေါင်း' : 'Total Trips'}
                </p>
                <p className="font-mono text-lg font-extrabold tabular-nums mt-0.5">
                  {myBookings.length}
                </p>
              </div>
              <div className="rounded-2xl bg-white/45 dark:bg-white/5 px-3 py-2.5 text-center">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E2538]/70 dark:text-slate-400">
                  {lang === 'my' ? 'လက်ရှိခရီး' : 'Active'}
                </p>
                <p className="font-mono text-lg font-extrabold tabular-nums mt-0.5">
                  {activeBookingsList.length}
                </p>
              </div>
              <div className="rounded-2xl bg-white/45 dark:bg-white/5 px-3 py-2.5 text-center">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E2538]/70 dark:text-slate-400">
                  {lang === 'my' ? 'Paid ပြေစာ' : 'Paid'}
                </p>
                <p className="font-mono text-lg font-extrabold tabular-nums mt-0.5">
                  {paidBookingsCount}
                </p>
              </div>
            </div>

            {isAdminUser && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onOpenAdminConsole}
                  className="w-full min-h-[54px] flex items-center justify-between gap-3 rounded-2xl bg-[#1E2538] hover:bg-slate-800 dark:bg-[#FFCE00] dark:hover:bg-[#FFD93B] text-white dark:text-[#1E2538] px-4 py-3 interactive-press cursor-pointer shadow-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="h-9 w-9 rounded-full bg-[#FFCE00] dark:bg-[#1E2538] text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center shrink-0">
                      <ShieldCheck className="h-5 w-5" />
                    </span>
                    <div className="text-left min-w-0">
                      <span className="block text-sm font-extrabold truncate">
                        {lang === 'my' ? 'Admin Console ဖွင့်မည်' : 'Open Admin Console'}
                      </span>
                      <span className="block text-[11px] text-slate-300 dark:text-[#1E2538]/80 truncate">
                        {lang === 'my'
                          ? 'ကားစာရင်း၊ ထိုင်ခုံရောင်းချမှု၊ ခရီးစဉ်နှင့် ငွေအတည်ပြုခြင်း စီမံရန်'
                          : 'Manage fleet, seat sales, trips, payments & admin accounts'}
                      </span>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#FFCE00] dark:text-[#1E2538] shrink-0" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Compact Shortcut Card to Orders Tab & Ride History */}
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-[0_10px_28px_-14px_rgba(15,23,42,0.09)] p-4 sm:p-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-10 w-10 rounded-2xl bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center shrink-0">
              <Ticket className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-extrabold text-[#1E2538] dark:text-white truncate">
                {lang === 'my' ? 'အော်ဒါအခြေအနေနှင့် ပြေစာများ' : 'Orders & Ride History'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {activeBookingsList.length > 0
                  ? lang === 'my'
                    ? `လက်ရှိ အော်ဒါ ${activeBookingsList.length} ခု · စုစုပေါင်း ${myBookings.length} ခု`
                    : `${activeBookingsList.length} active order(s) · ${myBookings.length} total`
                  : lang === 'my'
                    ? `စုစုပေါင်း မှတ်တမ်း ${myBookings.length} ခု`
                    : `${myBookings.length} saved booking(s) & receipts`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenOrders}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-4 text-xs font-extrabold text-[#1E2538] interactive-press cursor-pointer shrink-0 shadow-2xs"
          >
            {lang === 'my' ? 'အော်ဒါကြည့်မည်' : 'View Orders'}
            <ChevronRight className="h-4 w-4" />
          </button>
        </section>

        {/* Appearance, Language Switcher & Guide */}
        {appearanceCard}

        {/* Account Settings: Name Change & Password Change */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Name Change Card */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-[0_10px_28px_-14px_rgba(15,23,42,0.09)] p-5 flex flex-col gap-3.5">
            <h2 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white flex items-center gap-2.5">
              <span className="h-8 w-8 rounded-full bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center shrink-0">
                <Pencil className="h-4 w-4" />
              </span>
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
                  className={INPUT_CLASS}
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
                className="mt-auto w-full min-h-[42px] rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] disabled:opacity-60 text-[#1E2538] text-xs sm:text-sm font-extrabold interactive-press cursor-pointer shadow-2xs"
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
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-[0_10px_28px_-14px_rgba(15,23,42,0.09)] p-5 space-y-3.5">
            <h2 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white flex items-center gap-2.5">
              <span className="h-8 w-8 rounded-full bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center shrink-0">
                <KeyRound className="h-4 w-4" />
              </span>
              {lang === 'my' ? 'စကားဝှက် ပြောင်းလဲရန်' : 'Change Password'}
            </h2>

            {currentUser.provider === 'google' ? (
              <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 p-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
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
                  className={`${INPUT_CLASS} min-h-[40px]`}
                />
                <input
                  type="password"
                  aria-label="New password"
                  placeholder={
                    lang === 'my' ? 'စကားဝှက်အသစ် (အနည်းဆုံး ၆ လုံး)' : 'New password (min 6 chars)'
                  }
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={`${INPUT_CLASS} min-h-[40px]`}
                />
                <input
                  type="password"
                  aria-label="Confirm new password"
                  placeholder={lang === 'my' ? 'စကားဝှက်အသစ် အတည်ပြုပါ' : 'Confirm new password'}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className={`${INPUT_CLASS} min-h-[40px]`}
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
                  className="w-full min-h-[42px] rounded-xl bg-[#1E2538] dark:bg-[#FFCE00] hover:bg-slate-800 dark:hover:bg-[#FFD93B] disabled:opacity-60 text-white dark:text-[#1E2538] text-xs sm:text-sm font-extrabold interactive-press cursor-pointer"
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
      </div>
    );
  }

  // --- Signed Out View (Sign In / Create Account / Google Sign-In) ---
  return (
    <div className="max-w-md mx-auto space-y-4 py-2 animate-view-in">
      {authPromptMessage && (
        <div className="rounded-2xl bg-yellow-50 dark:bg-yellow-950/40 border border-yellow-300 dark:border-yellow-700/70 px-4 py-3 text-xs font-semibold text-slate-900 dark:text-yellow-200 flex items-center gap-2.5 animate-panel-in">
          <UserPlus className="h-4 w-4 text-red-600 dark:text-[#FFD302] shrink-0" />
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

      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.1)] overflow-hidden">
        <div className="h-2 w-full bg-[#FFCE00]" />
        <div className="p-6 sm:p-7 space-y-5">
          <div className="text-center space-y-1.5">
            <div className="relative mx-auto h-16 w-16 aspect-square p-0 rounded-full bg-[#1E2538] dark:bg-slate-800 ring-[3px] ring-[#FFCE00] overflow-hidden flex items-center justify-center shadow-md">
              <img
                src={DEFAULT_USER_AVATAR_URL}
                alt="Default avatar"
                referrerPolicy="no-referrer"
                className="block h-full w-full rounded-full object-cover object-center"
              />
            </div>
            <h1 className="font-display text-xl font-extrabold text-[#1E2538] dark:text-white">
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
            className="w-full min-h-[46px] flex items-center justify-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-[#F5F6FA] dark:hover:bg-slate-700 text-[#1E2538] dark:text-slate-100 text-sm font-bold interactive-press cursor-pointer disabled:opacity-60 shadow-2xs"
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
          <div className="grid grid-cols-2 gap-1 bg-[#F5F6FA] dark:bg-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setAuthMode('signin');
                setErrorMsg('');
              }}
              className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold interactive-press cursor-pointer ${
                authMode === 'signin'
                  ? 'bg-[#FFCE00] text-[#1E2538] shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#1E2538] dark:hover:text-white'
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
              className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold interactive-press cursor-pointer ${
                authMode === 'signup'
                  ? 'bg-[#FFCE00] text-[#1E2538] shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#1E2538] dark:hover:text-white'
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
                  className={`${INPUT_CLASS} min-h-[44px]`}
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
                className={`${INPUT_CLASS} min-h-[44px]`}
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="profile-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t.admin.passwordLabel}
                </label>
                {authMode === 'signin' && isFirebaseConfigured && onSendPasswordReset && (
                  <button
                    type="button"
                    disabled={resettingPw || loading}
                    onClick={() => void handleForgotPassword()}
                    className="text-[11px] font-bold text-[#1E2538] dark:text-[#FFCE00] hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {resettingPw
                      ? lang === 'my'
                        ? 'ပေးပို့နေသည်...'
                        : 'Sending...'
                      : lang === 'my'
                        ? 'စကားဝှက် မေ့နေပါသလား?'
                        : 'Forgot password?'}
                  </button>
                )}
              </div>
              <input
                id="profile-password"
                type="password"
                autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className={`${INPUT_CLASS} min-h-[44px]`}
              />
            </div>

            {resetMsg && (
              <div
                role="status"
                className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-start gap-2"
              >
                <Check className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{resetMsg}</span>
              </div>
            )}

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
                      className="inline-flex items-center gap-1 rounded-md bg-red-600 hover:bg-red-700 px-2 py-1 text-[10px] font-bold text-white shrink-0 cursor-pointer"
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
              className="w-full min-h-[46px] rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] disabled:opacity-60 text-[#1E2538] text-sm font-extrabold interactive-press cursor-pointer shadow-xs"
            >
              {authMode === 'signin'
                ? t.admin.signInBtn
                : lang === 'my'
                  ? 'အကောင့်ဖွင့်မည်'
                  : 'Create Account'}
            </button>
          </form>

          {isFirebaseConfigured ? (
            <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-3 text-[11px] text-slate-600 dark:text-slate-400 flex items-start gap-2 leading-relaxed">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>
                {lang === 'my'
                  ? 'Firebase Authentication ဖြင့် လုံခြုံစွာ ကာကွယ်ထားပါသည်။ Admin နှင့် Staff ဝန်ထမ်းများသည် သတ်မှတ်ထားသော Email + Password ဖြင့် ဝင်ရောက်နိုင်ပါသည်။'
                  : 'Protected by Firebase Authentication. Staff and admins sign in securely with their verified email and password.'}
              </span>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-3 text-[11px] text-slate-600 dark:text-slate-400 space-y-1.5 leading-relaxed">
              <p>
                <strong className="text-[#1E2538] dark:text-slate-200">
                  {lang === 'my' ? 'Offline Demo မှတ်ချက်:' : 'Offline Demo Mode:'}
                </strong>{' '}
                {lang === 'my'
                  ? 'Firebase Auth မချိတ်ဆက်ရသေးမီ စမ်းသပ်အသုံးပြုရန်အတွက်သာ ဖြစ်ပါသည်။'
                  : 'Previewing locally without Firebase Auth. Configure VITE_FIREBASE_* keys before production launch.'}
              </p>
              <button
                type="button"
                onClick={fillDemoOwner}
                className="font-bold text-[#1E2538] dark:text-[#FFCE00] hover:underline cursor-pointer"
              >
                {lang === 'my'
                  ? `Demo Admin ဖြင့် စမ်းသပ်ရန် (${DEMO_ADMIN_EMAIL})`
                  : `Fill Demo Owner (${DEMO_ADMIN_EMAIL} / ${DEMO_ADMIN_PASS})`}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Theme toggle, Language toggle & Guide accessible before signing in */}
      {appearanceCard}
    </div>
  );
};
