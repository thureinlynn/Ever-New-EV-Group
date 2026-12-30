import type { AdminAccount, UserProfile } from '../types';

export function sanitizeInitialSession(
  session: UserProfile | null,
  isCloudEnabled: boolean
): UserProfile | null {
  if (!session) return null;
  if (!session.email?.trim() || !session.uid?.trim()) return null;
  if (isCloudEnabled && session.provider === 'demo') {
    return null;
  }
  return session;
}

export function resolveIsAdminUser(params: {
  currentUser: UserProfile | null;
  admins: AdminAccount[];
  isCloudEnabled: boolean;
  cloudAdminsSynced: boolean;
  primaryOwnerEmail: string;
}): boolean {
  const { currentUser, admins, isCloudEnabled, cloudAdminsSynced, primaryOwnerEmail } = params;
  if (!currentUser) return false;
  const emailLower = currentUser.email.trim().toLowerCase();
  const ownerLower = primaryOwnerEmail.trim().toLowerCase();

  if (currentUser.role === 'driver') return false;

  if (isCloudEnabled) {
    if (currentUser.provider === 'demo') return false;
    if (emailLower === ownerLower) return true;

    const hasCloudRole = currentUser.role === 'owner' || currentUser.role === 'admin';
    if (!hasCloudRole) return false;

    if (cloudAdminsSynced) {
      return admins.some((a) => a.active && a.email.trim().toLowerCase() === emailLower);
    }
    return true;
  }

  if (emailLower === ownerLower) return true;
  return admins.some((a) => a.active && a.email.trim().toLowerCase() === emailLower);
}

/**
 * Ensures real-time role-scoped Firestore listeners only attach after Firebase Auth
 * finishes restoring the matching user session (prevents silent no-op listeners on reload).
 */
export function shouldAttachCloudListeners(params: {
  isCloudEnabled: boolean;
  currentUser: UserProfile | null;
  firebaseAuthUid: string | null;
}): boolean {
  const { isCloudEnabled, currentUser, firebaseAuthUid } = params;
  if (!isCloudEnabled || !currentUser || currentUser.provider === 'demo') {
    return false;
  }
  return Boolean(firebaseAuthUid) && firebaseAuthUid === currentUser.uid;
}

export function mapFirebaseAuthError(err: unknown, lang: 'en' | 'my' = 'en'): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();

  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return lang === 'my'
      ? 'အီးမေးလ် သို့မဟုတ် စကားဝှက် မမှန်ကန်ပါ။ ထပ်မံစစ်ဆေးပြီး ဝင်ရောက်ပါ။'
      : 'Invalid email or password. Please check your credentials and try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return lang === 'my'
      ? 'ဤအီးမေးလ်ဖြင့် အကောင့်ရှိပြီးသား ဖြစ်ပါသည်။ Sign In ဖြင့် ဝင်ရောက်ပါ။'
      : 'An account with this email already exists. Please sign in instead.';
  }
  if (code === 'auth/too-many-requests') {
    return lang === 'my'
      ? 'ကြိုးစားမှု များပြားနေပါသည်။ ခေတ္တစောင့်ဆိုင်းပြီးမှ ထပ်မံကြိုးစားပါ။'
      : 'Too many attempts. Please wait a moment before trying again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return lang === 'my'
      ? 'ဤ Domain ကို Firebase Authentication → Authorized Domains တွင် ထည့်သွင်းရန် လိုအပ်ပါသည်။'
      : 'This domain is not authorized in Firebase Authentication → Settings → Authorized domains.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return lang === 'my'
      ? 'Google ဝင်ရောက်မှု Window ကို ပိတ်လိုက်ပါသည်။'
      : 'Google Sign-In popup was closed before completing login.';
  }
  if (
    code === 'auth/network-request-failed' ||
    code === 'auth/internal-error' ||
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    lower.includes('db_timeout') ||
    lower.includes('timed out') ||
    lower.includes('client is offline') ||
    lower.includes('unavailable') ||
    lower.includes('network')
  ) {
    return lang === 'my'
      ? 'ကွန်ရက် သို့မဟုတ် Firebase ချိတ်ဆက်မှု ယာယီပြတ်တောက်နေပါသည်။ အင်တာနက်စစ်ဆေးပြီး ထပ်မံကြိုးစားပါ။'
      : 'Connection timed out or Firebase Auth encountered a temporary error. Check your internet connection and retry.';
  }
  return raw || (lang === 'my' ? 'အကောင့်ဝင်ရောက်၍ မရပါ။' : 'Authentication failed.');
}

