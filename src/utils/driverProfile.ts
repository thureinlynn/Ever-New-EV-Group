import type {
  DriverProfile,
  EmergencyContact,
  Language,
  UserProfile,
} from '../types';

const BASIC_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_YYYY_MM_DD_RE = /^\d{4}-\d{2}-\d{2}$/;

export type LicenseExpirySeverity = 'valid' | 'expiring_soon' | 'expired' | 'invalid';

export interface LicenseExpiryCountdown {
  severity: LicenseExpirySeverity;
  daysRemaining: number;
  monthsRemaining: number;
  labelEn: string;
  labelMy: string;
}

export function computeLicenseExpiryStatus(
  expiryDateStr: string,
  nowDate: Date = new Date()
): LicenseExpiryCountdown {
  const trimmed = String(expiryDateStr ?? '').trim();
  if (!DATE_YYYY_MM_DD_RE.test(trimmed)) {
    return {
      severity: 'invalid',
      daysRemaining: 0,
      monthsRemaining: 0,
      labelEn: 'Invalid expiry date',
      labelMy: 'သက်တမ်းကုန်ရက် မမှန်ကန်ပါ',
    };
  }

  const [y, m, d] = trimmed.split('-').map(Number);
  const expiryUtc = Date.UTC(y, m - 1, d);
  const todayUtc = Date.UTC(
    nowDate.getUTCFullYear(),
    nowDate.getUTCMonth(),
    nowDate.getUTCDate()
  );

  const diffDays = Math.floor((expiryUtc - todayUtc) / 86_400_000);
  const approxMonths = Math.floor(Math.abs(diffDays) / 30);

  if (diffDays < 0) {
    const overdue = Math.abs(diffDays);
    return {
      severity: 'expired',
      daysRemaining: diffDays,
      monthsRemaining: -approxMonths,
      labelEn: `Expired ${overdue} day${overdue === 1 ? '' : 's'} ago`,
      labelMy: `သက်တမ်းလွန်နေသည် (${overdue} ရက်)`,
    };
  }

  if (diffDays === 0) {
    return {
      severity: 'expired',
      daysRemaining: 0,
      monthsRemaining: 0,
      labelEn: 'Expires today — Renew immediately',
      labelMy: 'ယနေ့ သက်တမ်းကုန်မည်',
    };
  }

  if (diffDays <= 30) {
    return {
      severity: 'expiring_soon',
      daysRemaining: diffDays,
      monthsRemaining: approxMonths,
      labelEn: `Expiring soon · ${diffDays} day${diffDays === 1 ? '' : 's'} left`,
      labelMy: `မကြာမီ သက်တမ်းကုန်မည် (${diffDays} ရက်ကျန်)`,
    };
  }

  if (approxMonths >= 1) {
    const remDays = diffDays % 30;
    return {
      severity: 'valid',
      daysRemaining: diffDays,
      monthsRemaining: approxMonths,
      labelEn:
        remDays > 0
          ? `${approxMonths} mo ${remDays} d left`
          : `${approxMonths} month${approxMonths === 1 ? '' : 's'} left`,
      labelMy: `${approxMonths} လ ${remDays > 0 ? `${remDays} ရက် ` : ''}ကျန်`,
    };
  }

  return {
    severity: 'valid',
    daysRemaining: diffDays,
    monthsRemaining: 0,
    labelEn: `${diffDays} days left`,
    labelMy: `${diffDays} ရက် ကျန်`,
  };
}

/**
 * Normalizes Myanmar or international phone digits for tel: and Viber links.
 * Accepts "09-42100-4821", "09421004821", "+959421004821", etc.
 */
export function normalizeContactDigits(rawPhone: string): string {
  const cleaned = String(rawPhone ?? '')
    .trim()
    .replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    return `+${cleaned.slice(1).replace(/\+/g, '')}`;
  }
  if (cleaned.startsWith('09') && cleaned.length >= 9) {
    return `+959${cleaned.slice(2)}`;
  }
  if (cleaned.startsWith('959') && cleaned.length >= 10) {
    return `+${cleaned}`;
  }
  return cleaned;
}

export function formatTelHref(rawPhone?: string | null): string | null {
  if (!rawPhone) return null;
  const trimmed = rawPhone.trim();
  if (!trimmed) return null;
  const normalized = normalizeContactDigits(trimmed);
  if (!normalized || normalized.replace(/\D/g, '').length < 6) return null;
  return `tel:${normalized}`;
}

export function formatViberHref(rawViber?: string | null): string | null {
  if (!rawViber) return null;
  const trimmed = rawViber.trim();
  if (!trimmed) return null;
  const normalized = normalizeContactDigits(trimmed);
  if (!normalized || normalized.replace(/\D/g, '').length < 6) return null;
  return `viber://chat?number=${encodeURIComponent(normalized)}`;
}

export interface DriverFormInput {
  isEdit: boolean;
  email: string;
  password?: string;
  fullName: string;
  nrc: string;
  licenseNumber: string;
  licenseExpiryDate: string;
  phone: string;
  viberNumber: string;
  address: string;
  emergencyContacts: EmergencyContact[];
}

export type DriverValidationResult =
  | {
      ok: true;
      email: string;
      fullName: string;
      nrc: string;
      licenseNumber: string;
      licenseExpiryDate: string;
      phone: string;
      viberNumber: string;
      address: string;
      emergencyContacts: EmergencyContact[];
    }
  | { ok: false; errorEn: string; errorMy: string };

export function validateDriverInput(input: DriverFormInput): DriverValidationResult {
  const email = input.email.trim().toLowerCase();
  if (!email || !BASIC_EMAIL_RE.test(email)) {
    return {
      ok: false,
      errorEn: 'Please enter a valid driver email address.',
      errorMy: 'မှန်ကန်သော ယာဉ်မောင်း အီးမေးလ် ထည့်သွင်းပါ။',
    };
  }

  if (!input.isEdit) {
    const pw = input.password ?? '';
    if (pw.length < 6) {
      return {
        ok: false,
        errorEn: 'Login password must be at least 6 characters.',
        errorMy: 'အကောင့်ဝင် စကားဝှက်သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။',
      };
    }
  }

  const fullName = input.fullName.trim();
  if (fullName.length < 2) {
    return {
      ok: false,
      errorEn: 'Driver full name is required.',
      errorMy: 'ယာဉ်မောင်း အမည်အပြည့်အစုံ ဖြည့်စွက်ပါ။',
    };
  }

  const nrc = input.nrc.trim();
  if (nrc.length < 5) {
    return {
      ok: false,
      errorEn: 'NRC / National ID number is required.',
      errorMy: 'မှတ်ပုံတင် (NRC) နံပါတ် ဖြည့်စွက်ပါ။',
    };
  }

  const licenseNumber = input.licenseNumber.trim();
  if (licenseNumber.length < 4) {
    return {
      ok: false,
      errorEn: 'Driver license number is required.',
      errorMy: 'ယာဉ်မောင်းလိုင်စင် နံပါတ် ဖြည့်စွက်ပါ။',
    };
  }

  const licenseExpiryDate = input.licenseExpiryDate.trim();
  if (!DATE_YYYY_MM_DD_RE.test(licenseExpiryDate)) {
    return {
      ok: false,
      errorEn: 'Valid license expiry date (YYYY-MM-DD) is required.',
      errorMy: 'လိုင်စင် သက်တမ်းကုန်ဆုံးရက် ဖြည့်စွက်ပါ။',
    };
  }

  const phone = input.phone.trim();
  if (phone.replace(/\D/g, '').length < 6) {
    return {
      ok: false,
      errorEn: 'Primary contact phone (6+ digits) is required.',
      errorMy: 'ယာဉ်မောင်း ဖုန်းနံပါတ် (အနည်းဆုံး ၆ လုံး) ဖြည့်စွက်ပါ။',
    };
  }

  const viberNumber = (input.viberNumber || phone).trim();
  if (viberNumber.replace(/\D/g, '').length < 6) {
    return {
      ok: false,
      errorEn: 'Valid Viber number (6+ digits) is required.',
      errorMy: 'မှန်ကန်သော Viber နံပါတ် ဖြည့်စွက်ပါ။',
    };
  }

  const address = input.address.trim();
  if (address.length < 4) {
    return {
      ok: false,
      errorEn: 'Driver residential address is required.',
      errorMy: 'နေရပ်လိပ်စာ ဖြည့်စွက်ပါ။',
    };
  }

  const cleanedEmergency = input.emergencyContacts
    .map((c) => ({
      name: c.name.trim(),
      relation: c.relation.trim(),
      phone: c.phone.trim(),
    }))
    .filter((c) => c.name || c.relation || c.phone);

  if (cleanedEmergency.length === 0) {
    return {
      ok: false,
      errorEn: 'Add at least one emergency contact.',
      errorMy: 'အရေးပေါ် ဆက်သွယ်ရမည့်သူ အနည်းဆုံး ၁ ဦး ထည့်သွင်းပါ။',
    };
  }

  for (const ec of cleanedEmergency) {
    if (!ec.name || !ec.relation || ec.phone.replace(/\D/g, '').length < 6) {
      return {
        ok: false,
        errorEn: 'Each emergency contact must include name, relation, and valid phone.',
        errorMy: 'အရေးပေါ် ဆက်သွယ်သူတိုင်းတွင် အမည်၊ တော်စပ်ပုံနှင့် ဖုန်းနံပါတ် ပြည့်စုံစွာ ဖြည့်ပါ။',
      };
    }
  }

  return {
    ok: true,
    email,
    fullName,
    nrc,
    licenseNumber,
    licenseExpiryDate,
    phone,
    viberNumber,
    address,
    emergencyContacts: cleanedEmergency,
  };
}

export function isDriverRoleUser(params: {
  currentUser: UserProfile | null;
  drivers: readonly DriverProfile[];
  isAdmin: boolean;
}): boolean {
  const { currentUser, drivers, isAdmin } = params;
  if (!currentUser || isAdmin) return false;
  if (currentUser.role === 'driver') return true;
  const emailLower = currentUser.email.trim().toLowerCase();
  return drivers.some((d) => d.active && d.email.trim().toLowerCase() === emailLower);
}

export function findDriverForUser(
  currentUser: UserProfile | null,
  drivers: readonly DriverProfile[]
): DriverProfile | null {
  if (!currentUser) return null;
  const emailLower = currentUser.email.trim().toLowerCase();
  return (
    drivers.find(
      (d) => d.authUid === currentUser.uid || d.email.trim().toLowerCase() === emailLower
    ) ?? null
  );
}

export function resolveAppShellMode(params: {
  currentUser: UserProfile | null;
  isAdmin: boolean;
  isDriver: boolean;
  adminOpen: boolean;
}): 'driver' | 'admin' | 'customer' {
  const { currentUser, isAdmin, isDriver, adminOpen } = params;
  if (!currentUser) return 'customer';
  // Driver isolation takes strict precedence over customer UI and never enters admin console
  if (isDriver && !isAdmin) return 'driver';
  if (isAdmin && adminOpen) return 'admin';
  return 'customer';
}

export function formatLicenseCountdownBannerText(
  expiry: LicenseExpiryCountdown,
  lang: Language
): string {
  return lang === 'my' ? expiry.labelMy : expiry.labelEn;
}
