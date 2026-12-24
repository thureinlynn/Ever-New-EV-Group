import { buildSeedDatabase } from '../data/seedData';
import type { AdminSession, AppDatabase } from '../types';

const DB_STORAGE_KEY = 'evernew_ev_db_v2';
const ADMIN_SESSION_KEY = 'evernew_ev_admin_session_v1';
const LANG_STORAGE_KEY = 'evernew_ev_lang_v1';

// Demo staff credentials (production deployment should use real backend / Firebase Auth)
export const DEMO_ADMIN_EMAIL = 'evernewev.app@gmail.com';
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

/**
 * Repository layer abstracting persistence.
 * Replace these methods with Firestore/Supabase calls when scaling to multi-device cloud sync.
 */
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
        version: typeof parsed.version === 'number' ? parsed.version : 1,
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

  loadAdminSession(): AdminSession | null {
    if (!isBrowser()) return null;
    try {
      const raw = window.localStorage.getItem(ADMIN_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AdminSession;
      if (parsed && typeof parsed.email === 'string') return parsed;
      return null;
    } catch {
      return null;
    }
  },

  saveAdminSession(session: AdminSession): void {
    if (!isBrowser()) return;
    window.localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
  },

  clearAdminSession(): void {
    if (!isBrowser()) return;
    window.localStorage.removeItem(ADMIN_SESSION_KEY);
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
};
