import type { Booking, Language } from '../types';

export interface StaffAccountValidationInput {
  email: string;
  displayName: string;
  password: string;
}

export type StaffAccountValidationResult =
  | {
      ok: true;
      email: string;
      displayName: string;
      password: string;
    }
  | {
      ok: false;
      errorEn: string;
      errorMy: string;
    };

const BASIC_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateStaffAccountInput(
  input: StaffAccountValidationInput
): StaffAccountValidationResult {
  const email = input.email.trim().toLowerCase();
  if (!email || !BASIC_EMAIL_RE.test(email)) {
    return {
      ok: false,
      errorEn: 'Please enter a valid staff email address.',
      errorMy: 'မှန်ကန်သော ဝန်ထမ်း အီးမေးလ် ထည့်သွင်းပါ။',
    };
  }

  const password = input.password;
  if (!password || password.length < 6) {
    return {
      ok: false,
      errorEn: 'Please enter a login password (at least 6 characters).',
      errorMy: 'အကောင့်ဝင်ရန် စကားဝှက် (အနည်းဆုံး ၆ လုံး) ထည့်သွင်းပါ။',
    };
  }

  const displayName = input.displayName.trim() || email.split('@')[0];
  return {
    ok: true,
    email,
    displayName,
    password,
  };
}

export function mapStaffProvisionError(err: unknown, lang: Language = 'en'): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');

  if (
    code === 'auth/email-already-in-use' ||
    code === 'auth/wrong-password' ||
    code === 'auth/invalid-credential'
  ) {
    return lang === 'my'
      ? 'ဤအီးမေးလ်ဖြင့် အကောင့်ရှိပြီးသားဖြစ်ပြီး စကားဝှက် မတူညီပါ။ ရှိပြီးသား စကားဝှက်ကို ထည့်ပါ သို့မဟုတ် အီးမေးလ်အသစ် သုံးပါ။'
      : 'An account with this email already exists under a different password. Enter their current password or use a new staff email.';
  }

  if (code === 'auth/weak-password') {
    return lang === 'my'
      ? 'စကားဝှက်သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။'
      : 'Password must be at least 6 characters.';
  }

  if (code === 'auth/invalid-email') {
    return lang === 'my'
      ? 'အီးမေးလ် ပုံစံ မမှန်ကန်ပါ။'
      : 'Please enter a valid email address.';
  }

  const lowerMsg = rawMessage.toLowerCase();
  if (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    lowerMsg.includes('missing or insufficient permissions') ||
    lowerMsg.includes('permission-denied') ||
    lowerMsg.includes('permission_denied')
  ) {
    return lang === 'my'
      ? 'Firestore ခွင့်ပြုချက် မလုံလောက်ပါ (Missing or insufficient permissions)။ "firestore.rules ကူးမည်" ခလုတ်ကို နှိပ်ပြီး Firebase Console → Firestore Database → Rules တွင် Paste & Publish လုပ်ပါ။'
      : 'Firestore permission denied ("Missing or insufficient permissions"). Click "Copy firestore.rules" and Publish the updated rules in Firebase Console → Firestore Database → Rules.';
  }

  return rawMessage || (lang === 'my' ? 'ဝန်ထမ်းအကောင့် ဖန်တီး၍ မရပါ။' : 'Failed to create staff account.');
}

export function isActiveOrderStatus(status: Booking['status']): boolean {
  return status === 'Pending' || status === 'Confirmed' || status === 'Picked Up';
}

export function getActiveBookingsForUser(
  bookings: Booking[],
  user: { uid: string; email: string } | null
): Booking[] {
  if (!user) return [];
  const emailLower = user.email.trim().toLowerCase();
  return bookings
    .filter(
      (b) =>
        isActiveOrderStatus(b.status) &&
        (b.userId === user.uid || (b.userEmail && b.userEmail.toLowerCase() === emailLower))
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
