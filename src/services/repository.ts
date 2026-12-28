import { buildSeedDatabase } from '../data/seedData';
import type {
  AdminAccount,
  AppDatabase,
  AppNotification,
  DriverCashSettlement,
  DriverLiveLocation,
  DriverProfile,
  ExpenseEntry,
  UserProfile,
} from '../types';
import { DEFAULT_USER_AVATAR_URL, PRIMARY_OWNER_EMAIL } from '../constants/brand';

const DB_STORAGE_KEY = 'evernew_ev_db_v3';
const USER_SESSION_KEY = 'evernew_ev_user_session_v1';
const USERS_KEY = 'evernew_ev_users_v1';
const ADMINS_KEY = 'evernew_ev_admins_v1';
const DRIVERS_KEY = 'evernew_ev_drivers_v1';
const DRIVER_LOCATIONS_KEY = 'evernew_ev_driver_locations_v1';
const DRIVER_SETTLEMENTS_KEY = 'evernew_ev_driver_settlements_v1';
const EXPENSES_KEY = 'evernew_ev_expenses_v1';
const NOTIFICATIONS_KEY = 'evernew_ev_notifications_v1';
const NOTIF_READ_IDS_KEY = 'evernew_ev_notif_read_ids_v1';
const NOTIF_DISMISSED_IDS_KEY = 'evernew_ev_notif_dismissed_ids_v1';
const LANG_STORAGE_KEY = 'evernew_ev_lang_v1';
const THEME_STORAGE_KEY = 'evernew_ev_theme_v1';
const COOKIE_CONSENT_KEY = 'evernew_ev_cookie_accepted_v1';
const ONBOARDING_SEEN_KEY = 'evernew_ev_onboarding_seen_v1';

// Demo password ONLY for offline/local preview mode (replace with strong Firebase Auth in production)
export const DEMO_ADMIN_EMAIL = PRIMARY_OWNER_EMAIL;
export const DEMO_ADMIN_PASS = '123456';

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function validateDatabaseShape(raw: unknown): raw is AppDatabase {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Record<string, unknown>;
  return (
    Array.isArray(candidate.vehicles) &&
    Array.isArray(candidate.trips) &&
    Array.isArray(candidate.bookings)
  );
}

function defaultAdmins(): AdminAccount[] {
  return [
    {
      email: PRIMARY_OWNER_EMAIL,
      displayName: 'Ever New EV Owner',
      role: 'owner',
      active: true,
      addedBy: PRIMARY_OWNER_EMAIL,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];
}

export const appRepository = {
  loadDatabase(): AppDatabase {
    if (!isBrowser()) return buildSeedDatabase();
    try {
      const saved = window.localStorage.getItem(DB_STORAGE_KEY);
      if (!saved) {
        const seed = buildSeedDatabase();
        window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(seed));
        return seed;
      }
      const parsed: unknown = JSON.parse(saved);
      if (!validateDatabaseShape(parsed)) {
        const seed = buildSeedDatabase();
        window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(seed));
        return seed;
      }
      return parsed;
    } catch {
      return buildSeedDatabase();
    }
  },

  saveDatabase(db: AppDatabase): void {
    if (!isBrowser()) return;
    try {
      const payload: AppDatabase = {
        ...db,
        updatedAt: new Date().toISOString(),
      };
      window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors gracefully
    }
  },

  resetDemoData(): AppDatabase {
    const seed = buildSeedDatabase();
    this.saveDatabase(seed);
    if (isBrowser()) {
      try {
        window.localStorage.removeItem(NOTIFICATIONS_KEY);
        window.localStorage.removeItem(NOTIF_READ_IDS_KEY);
        window.localStorage.removeItem(NOTIF_DISMISSED_IDS_KEY);
        window.localStorage.removeItem(DRIVER_LOCATIONS_KEY);
        window.localStorage.removeItem(DRIVER_SETTLEMENTS_KEY);
        window.localStorage.setItem(EXPENSES_KEY, '[]');
      } catch {
        // Ignore storage quota errors gracefully
      }
    }
    return seed;
  },

  exportJson(db: AppDatabase): string {
    return JSON.stringify(
      {
        ...db,
        exportedAt: new Date().toISOString(),
        app: 'Ever New EV Group',
      },
      null,
      2
    );
  },

  importJson(jsonText: string): { ok: true; data: AppDatabase } | { ok: false; error: string } {
    try {
      const parsed: unknown = JSON.parse(jsonText);
      if (!validateDatabaseShape(parsed)) {
        return {
          ok: false,
          error: 'Invalid backup structure. Expected vehicles, trips, and bookings arrays.',
        };
      }
      const normalized: AppDatabase = {
        version: typeof parsed.version === 'number' ? parsed.version : 3,
        vehicles: parsed.vehicles,
        trips: parsed.trips,
        bookings: parsed.bookings,
        updatedAt: new Date().toISOString(),
      };
      this.saveDatabase(normalized);
      return { ok: true, data: normalized };
    } catch {
      return { ok: false, error: 'Could not parse JSON file.' };
    }
  },

  // --- Local user session & demo directory ---

  loadUserSession(): UserProfile | null {
    if (!isBrowser()) return null;
    try {
      const raw = window.localStorage.getItem(USER_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as UserProfile;
      if (parsed && typeof parsed.email === 'string' && typeof parsed.uid === 'string') {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  },

  saveUserSession(profile: UserProfile): void {
    if (!isBrowser()) return;
    window.localStorage.setItem(USER_SESSION_KEY, JSON.stringify(profile));
  },

  clearUserSession(): void {
    if (!isBrowser()) return;
    window.localStorage.removeItem(USER_SESSION_KEY);
  },

  loadLocalUsers(): (UserProfile & { password?: string })[] {
    if (!isBrowser()) return [];
    try {
      const raw = window.localStorage.getItem(USERS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveLocalUser(profile: UserProfile, password?: string): void {
    if (!isBrowser()) return;
    const list = this.loadLocalUsers();
    const email = profile.email.trim().toLowerCase();
    const idx = list.findIndex((u) => u.email.toLowerCase() === email);
    const entry = {
      ...profile,
      email,
      photoUrl: profile.photoUrl || DEFAULT_USER_AVATAR_URL,
      ...(password ? { password } : {}),
    };
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...entry };
    } else {
      list.push(entry);
    }
    window.localStorage.setItem(USERS_KEY, JSON.stringify(list));
  },

  stripLocalPasswords(): void {
    if (!isBrowser()) return;
    const list = this.loadLocalUsers();
    if (list.length === 0) return;
    let changed = false;
    const cleaned = list.map((u) => {
      if ('password' in u && u.password !== undefined) {
        changed = true;
        const { password: _pw, ...rest } = u;
        return rest;
      }
      return u;
    });
    if (changed) {
      window.localStorage.setItem(USERS_KEY, JSON.stringify(cleaned));
    }
  },

  // --- Admin accounts directory (local fallback) ---

  loadAdmins(): AdminAccount[] {
    if (!isBrowser()) return defaultAdmins();
    try {
      const raw = window.localStorage.getItem(ADMINS_KEY);
      if (!raw) {
        const seed = defaultAdmins();
        window.localStorage.setItem(ADMINS_KEY, JSON.stringify(seed));
        return seed;
      }
      const parsed = JSON.parse(raw) as AdminAccount[];
      if (!Array.isArray(parsed) || parsed.length === 0) return defaultAdmins();
      const hasOwner = parsed.some(
        (a) => a.email.toLowerCase() === PRIMARY_OWNER_EMAIL
      );
      return hasOwner ? parsed : [...defaultAdmins(), ...parsed];
    } catch {
      return defaultAdmins();
    }
  },

  saveAdmins(admins: AdminAccount[]): void {
    if (!isBrowser()) return;
    window.localStorage.setItem(ADMINS_KEY, JSON.stringify(admins));
  },

  loadDrivers(): DriverProfile[] {
    if (!isBrowser()) return [];
    try {
      const raw = window.localStorage.getItem(DRIVERS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as DriverProfile[]) : [];
    } catch {
      return [];
    }
  },

  saveDrivers(drivers: DriverProfile[]): void {
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(DRIVERS_KEY, JSON.stringify(drivers));
    } catch {
      // Ignore storage quota errors
    }
  },

  loadDriverLocations(): DriverLiveLocation[] {
    if (!isBrowser()) return [];
    try {
      const raw = window.localStorage.getItem(DRIVER_LOCATIONS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as DriverLiveLocation[]) : [];
    } catch {
      return [];
    }
  },

  saveDriverLocations(locations: DriverLiveLocation[]): void {
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(DRIVER_LOCATIONS_KEY, JSON.stringify(locations));
    } catch {
      // Ignore storage quota errors
    }
  },

  loadLanguage(): 'my' | 'en' {
    if (!isBrowser()) return 'my';
    const raw = window.localStorage.getItem(LANG_STORAGE_KEY);
    return raw === 'en' ? 'en' : 'my';
  },

  saveLanguage(lang: 'my' | 'en'): void {
    if (!isBrowser()) return;
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  },

  loadTheme(): 'light' | 'dark' {
    if (!isBrowser()) return 'light';
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  },

  saveTheme(theme: 'light' | 'dark'): void {
    if (!isBrowser()) return;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  },

  hasAcceptedCookies(): boolean {
    if (!isBrowser()) return true;
    return window.localStorage.getItem(COOKIE_CONSENT_KEY) === '1';
  },

  acceptCookies(): void {
    if (!isBrowser()) return;
    window.localStorage.setItem(COOKIE_CONSENT_KEY, '1');
  },

  hasSeenOnboarding(): boolean {
    if (!isBrowser()) return true;
    return window.localStorage.getItem(ONBOARDING_SEEN_KEY) === '1';
  },

  markOnboardingSeen(): void {
    if (!isBrowser()) return;
    window.localStorage.setItem(ONBOARDING_SEEN_KEY, '1');
  },

  updateLocalUserPassword(
    email: string,
    currentPassword: string,
    newPassword: string
  ): { ok: boolean; error?: string } {
    if (!isBrowser()) return { ok: false, error: 'Storage unavailable.' };
    const cleanEmail = email.trim().toLowerCase();
    const list = this.loadLocalUsers();
    const idx = list.findIndex((u) => u.email.toLowerCase() === cleanEmail);
    if (idx < 0) {
      return { ok: false, error: 'Local demo account password cannot be changed.' };
    }
    if (list[idx].password && list[idx].password !== currentPassword) {
      return { ok: false, error: 'Current password is incorrect.' };
    }
    list[idx] = { ...list[idx], password: newPassword, updatedAt: new Date().toISOString() };
    window.localStorage.setItem(USERS_KEY, JSON.stringify(list));
    return { ok: true };
  },

  // --- Admin ERP Operating Expenses ---

  loadExpenses(): ExpenseEntry[] {
    if (!isBrowser()) return [];
    try {
      const raw = window.localStorage.getItem(EXPENSES_KEY);
      if (!raw) {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        const seed: ExpenseEntry[] = [
          {
            id: 'exp-seed-1',
            date: today,
            category: 'Charging',
            description: 'Taungoo DC Fast Charge (115 Mile Stop)',
            amountMmk: 18500,
            paymentMethod: 'KBZPay',
            vehicleId: 'veh-bz3x-1',
            recordedBy: PRIMARY_OWNER_EMAIL,
            createdAt: now.toISOString(),
          },
          {
            id: 'exp-seed-2',
            date: today,
            category: 'Toll',
            description: 'Yangon-Taungoo Expressway Toll Pass',
            amountMmk: 6000,
            paymentMethod: 'Cash',
            vehicleId: 'veh-aion-y',
            recordedBy: PRIMARY_OWNER_EMAIL,
            createdAt: now.toISOString(),
          },
          {
            id: 'exp-seed-3',
            date: today,
            category: 'Driver',
            description: 'Morning Shift Driver Allowance',
            amountMmk: 25000,
            paymentMethod: 'WavePay',
            recordedBy: PRIMARY_OWNER_EMAIL,
            createdAt: now.toISOString(),
          },
        ];
        window.localStorage.setItem(EXPENSES_KEY, JSON.stringify(seed));
        return seed;
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as ExpenseEntry[]) : [];
    } catch {
      return [];
    }
  },

  saveExpenses(expenses: ExpenseEntry[]): void {
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(EXPENSES_KEY, JSON.stringify(expenses));
    } catch {
      // Ignore storage quota errors
    }
  },

  // --- Booking & Admin Notifications ---

  loadNotifications(): AppNotification[] {
    if (!isBrowser()) return [];
    try {
      const raw = window.localStorage.getItem(NOTIFICATIONS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as AppNotification[]) : [];
    } catch {
      return [];
    }
  },

  saveNotifications(notifications: AppNotification[]): void {
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(
        NOTIFICATIONS_KEY,
        JSON.stringify(notifications.slice(0, 200))
      );
    } catch {
      // Ignore storage quota errors
    }
  },

  loadNotificationReadIds(): string[] {
    if (!isBrowser()) return [];
    try {
      const raw = window.localStorage.getItem(NOTIF_READ_IDS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  },

  saveNotificationReadIds(ids: string[]): void {
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(NOTIF_READ_IDS_KEY, JSON.stringify(ids.slice(-300)));
    } catch {
      // Ignore storage quota errors
    }
  },

  loadNotificationDismissedIds(): string[] {
    if (!isBrowser()) return [];
    try {
      const raw = window.localStorage.getItem(NOTIF_DISMISSED_IDS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  },

  saveNotificationDismissedIds(ids: string[]): void {
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(NOTIF_DISMISSED_IDS_KEY, JSON.stringify(ids.slice(-300)));
    } catch {
      // Ignore storage quota errors
    }
  },

  // --- Driver Cash Clearance Settlements ---

  loadDriverSettlements(): DriverCashSettlement[] {
    if (!isBrowser()) return [];
    try {
      const raw = window.localStorage.getItem(DRIVER_SETTLEMENTS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as DriverCashSettlement[]) : [];
    } catch {
      return [];
    }
  },

  saveDriverSettlements(settlements: DriverCashSettlement[]): void {
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(
        DRIVER_SETTLEMENTS_KEY,
        JSON.stringify(settlements.slice(0, 500))
      );
    } catch {
      // Ignore storage quota errors
    }
  },
};
