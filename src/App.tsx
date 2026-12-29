import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ClipboardList,
  Download,
  KeyRound,
  UserRound,
} from 'lucide-react';
import type {
  AdminAccount,
  AppDatabase,
  AppNotification,
  AppTab,
  Booking,
  BookingStatus,
  DispatchStatus,
  DriverCashSettlement,
  DriverLiveLocation,
  DriverProfile,
  ExpenseEntry,
  Language,
  PaymentMethod,
  RouteId,
  Trip,
  UserProfile,
  Vehicle,
} from './types';
import { TRANSLATIONS } from './i18n/translations';
import { buildSeedDatabase } from './data/seedData';
import {
  appRepository,
  DEMO_ADMIN_EMAIL,
  DEMO_ADMIN_PASS,
} from './services/repository';
import {
  cloudRepository,
  DEFAULT_USER_AVATAR_URL,
  normalizeTimeHHmm,
  PRIMARY_OWNER_EMAIL,
} from './services/cloudRepository';
import { resolveProfileAvatarUrl } from './constants/brand';
import {
  DEFAULT_PAYMENT_METHOD,
  isPaymentMethodEnabled,
} from './constants/payments';
import {
  calculateSeatsTotal,
  canBookSeats,
  checkVehicleCharterAvailability,
  clampToMinPrebookDate,
  generateReferenceCode,
  generateUniqueEntityId,
  getMinPrebookDate,
  syncVehicleActiveSlots,
} from './utils/availability';
import {
  mapStaffProvisionError,
  validateStaffAccountInput,
} from './utils/staffValidation';
import {
  mapFirebaseAuthError,
  resolveIsAdminUser,
  sanitizeInitialSession,
  shouldAttachCloudListeners,
} from './utils/authSafety';
import {
  findDriverForUser,
  isDriverRoleUser,
  resolveAppShellMode,
  validateDriverInput,
} from './utils/driverProfile';
import {
  applyDispatchTransition,
  isBookingAssignedToDriver,
  mapDispatchStatusToNotificationKind,
  resolveAssignedDriverSnapshot,
} from './utils/dispatchLifecycle';
import {
  buildAdminBookingNotification,
  buildAdminDriverLifecycleNotification,
  buildDriverCancelledNotification,
  buildDriverDispatchNotification,
  buildUserBookingNotification,
  dispatchBrowserNotification,
  mergeAdminNotifications,
  mergeDriverNotifications,
  mergeUserNotifications,
} from './utils/notifications';
import { resolveRouteConfig } from './data/routesConfig';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useAppVersionCheck } from './hooks/useAppVersionCheck';
import { BrandLogo } from './components/BrandLogo';
import { BookSeatView } from './components/BookSeatView';
import type { AdminMutationResult } from './components/AdminFleetPanel';
import {
  AppUpdateBar,
  OfflineBar,
  PWAInlineNotice,
  PWAInstallModal,
} from './components/PWAInstallBanner';
import { CarSeatIcon } from './components/CarSeatIcon';
import { CookieConsentBanner } from './components/CookieConsentBanner';

// Route- & modal-level code splitting keeps the initial JS payload tiny for fast boot
const CharterCarView = lazy(() =>
  import('./components/CharterCarView').then((m) => ({ default: m.CharterCarView }))
);
const OrdersView = lazy(() =>
  import('./components/OrdersView').then((m) => ({ default: m.OrdersView }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const AdminDashboardView = lazy(() =>
  import('./components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView }))
);
const DriverDashboardView = lazy(() =>
  import('./components/DriverDashboardView').then((m) => ({ default: m.DriverDashboardView }))
);
const TicketModal = lazy(() =>
  import('./components/TicketModal').then((m) => ({ default: m.TicketModal }))
);
const OnboardingModal = lazy(() =>
  import('./components/OnboardingModal').then((m) => ({ default: m.OnboardingModal }))
);
const AuthRequiredModal = lazy(() =>
  import('./components/AuthRequiredModal').then((m) => ({ default: m.AuthRequiredModal }))
);

function ViewFallback() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true">
      <div className="h-36 rounded-3xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/60 dark:border-slate-800" />
      <div className="h-28 rounded-3xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/60 dark:border-slate-800" />
    </div>
  );
}

export default function App() {
  const [lang, setLang] = useState<Language>(() => appRepository.loadLanguage());
  const [activeTab, setActiveTab] = useState<AppTab>('book');
  const [adminOpen, setAdminOpen] = useState(false);
  const {
    buildId: appBuildId,
    updateAvailable,
    isChecking: isCheckingUpdate,
    isUpdating: isUpdatingApp,
    checkResult: updateCheckResult,
    checkForUpdate,
    applyUpdate: applyAppUpdate,
  } = useAppVersionCheck();

  const [db, setDb] = useState<AppDatabase>(() => appRepository.loadDatabase());
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() =>
    sanitizeInitialSession(appRepository.loadUserSession(), cloudRepository.isEnabled())
  );
  const [admins, setAdmins] = useState<AdminAccount[]>(() =>
    appRepository.loadAdmins()
  );
  const [drivers, setDrivers] = useState<DriverProfile[]>(() =>
    appRepository.loadDrivers()
  );
  const [driverLocations, setDriverLocations] = useState<DriverLiveLocation[]>(() =>
    appRepository.loadDriverLocations()
  );
  const [driverSettlements, setDriverSettlements] = useState<DriverCashSettlement[]>(() =>
    appRepository.loadDriverSettlements()
  );
  const [cloudAdminsSynced, setCloudAdminsSynced] = useState(false);
  const [expenses, setExpenses] = useState<ExpenseEntry[]>(() =>
    appRepository.loadExpenses()
  );
  const [explicitNotifications, setExplicitNotifications] = useState<AppNotification[]>(() =>
    appRepository.loadNotifications()
  );
  const [notifReadIds, setNotifReadIds] = useState<string[]>(() =>
    appRepository.loadNotificationReadIds()
  );
  const [notifDismissedIds, setNotifDismissedIds] = useState<string[]>(() =>
    appRepository.loadNotificationDismissedIds()
  );

  // Cloud sync state & refs
  const cloudVehiclesSyncedRef = useRef(false);
  const cloudTripsSyncedRef = useRef(false);
  const catalogHasErrorRef = useRef(false);
  const [catalogSyncNonce, setCatalogSyncNonce] = useState(0);
  const [cloudSyncNonce, setCloudSyncNonce] = useState(0);
  const [firebaseAuthUid, setFirebaseAuthUid] = useState<string | null>(() =>
    cloudRepository.getCurrentAuthUid()
  );
  const [isCloudCatalogEmpty, setIsCloudCatalogEmpty] = useState(false);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [carsSyncError, setCarsSyncError] = useState<string | null>(null);
  const [tripsSyncError, setTripsSyncError] = useState<string | null>(null);
  const [headerAvatarFailed, setHeaderAvatarFailed] = useState(false);

  // Customer filters
  const [seatRoute, setSeatRoute] = useState<RouteId>('tgo-ygn');
  const [seatDate, setSeatDate] = useState<string>(() => getMinPrebookDate());
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);

  const [charterRoute, setCharterRoute] = useState<RouteId>('tgo-ygn');
  const [charterDate, setCharterDate] = useState<string>(() => getMinPrebookDate());
  const [charterTime, setCharterTime] = useState<string>('08:30');

  // Ticket / Invoice / Official Paid Receipt modal
  const [ticketModalState, setTicketModalState] = useState<{
    booking: Booking;
    mode: 'pending' | 'confirmed' | 'detail';
  } | null>(null);
  const seenBrowserNotifIdsRef = useRef<Set<string>>(new Set());
  const browserNotifBaselineKeyRef = useRef<string | null>(null);

  // PWA install & offline
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  // Theme, cookie consent, onboarding & auth-required booking gate
  const [theme, setTheme] = useState<'light' | 'dark'>(() => appRepository.loadTheme());
  const [cookieAccepted, setCookieAccepted] = useState<boolean>(() =>
    appRepository.hasAcceptedCookies()
  );
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return false;
    }
    return !appRepository.hasSeenOnboarding();
  });
  const [authRequiredState, setAuthRequiredState] = useState<{
    open: boolean;
    context?: string;
  }>({ open: false });
  const [profileAuthMode, setProfileAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authPromptMessage, setAuthPromptMessage] = useState<string>('');

  const t = TRANSLATIONS[lang];

  const isAdminUser = useMemo(
    () =>
      resolveIsAdminUser({
        currentUser,
        admins,
        isCloudEnabled: cloudRepository.isEnabled(),
        cloudAdminsSynced,
        primaryOwnerEmail: PRIMARY_OWNER_EMAIL,
      }),
    [currentUser, admins, cloudAdminsSynced]
  );

  const isDriverUser = useMemo(
    () =>
      isDriverRoleUser({
        currentUser,
        drivers,
        isAdmin: isAdminUser,
      }),
    [currentUser, drivers, isAdminUser]
  );

  const currentDriverProfile = useMemo(
    () => (isDriverUser ? findDriverForUser(currentUser, drivers) : null),
    [isDriverUser, currentUser, drivers]
  );

  const appShellMode = useMemo(
    () =>
      resolveAppShellMode({
        currentUser,
        isAdmin: isAdminUser,
        isDriver: isDriverUser,
        adminOpen,
      }),
    [currentUser, isAdminUser, isDriverUser, adminOpen]
  );

  useEffect(() => {
    document.documentElement.lang = lang;
    appRepository.saveLanguage(lang);
  }, [lang]);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    appRepository.saveTheme(theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#0B101B' : '#FFCE00');
    }
  }, [theme]);

  // Debounce synchronous localStorage JSON serialization so clicks & Firestore ticks stay snappy
  useEffect(() => {
    const id = window.setTimeout(() => appRepository.saveDatabase(db), 350);
    return () => window.clearTimeout(id);
  }, [db]);

  useEffect(() => {
    const id = window.setTimeout(() => appRepository.saveAdmins(admins), 350);
    return () => window.clearTimeout(id);
  }, [admins]);

  useEffect(() => {
    const id = window.setTimeout(() => appRepository.saveDrivers(drivers), 350);
    return () => window.clearTimeout(id);
  }, [drivers]);

  useEffect(() => {
    const id = window.setTimeout(
      () => appRepository.saveDriverLocations(driverLocations),
      350
    );
    return () => window.clearTimeout(id);
  }, [driverLocations]);

  useEffect(() => {
    const id = window.setTimeout(
      () => appRepository.saveDriverSettlements(driverSettlements),
      350
    );
    return () => window.clearTimeout(id);
  }, [driverSettlements]);

  useEffect(() => {
    const id = window.setTimeout(() => appRepository.saveExpenses(expenses), 350);
    return () => window.clearTimeout(id);
  }, [expenses]);

  useEffect(() => {
    const id = window.setTimeout(
      () => appRepository.saveNotifications(explicitNotifications),
      250
    );
    return () => window.clearTimeout(id);
  }, [explicitNotifications]);

  useEffect(() => {
    appRepository.saveNotificationReadIds(notifReadIds);
  }, [notifReadIds]);

  useEffect(() => {
    appRepository.saveNotificationDismissedIds(notifDismissedIds);
  }, [notifDismissedIds]);

  useEffect(() => {
    setHeaderAvatarFailed(false);
  }, [currentUser?.uid, currentUser?.photoUrl]);

  // Real-time Firebase Spark public catalog (cars + trips); re-subscribes on retry or post-auth recovery
  useEffect(() => {
    if (!cloudRepository.isEnabled()) return;

    let cancelled = false;
    catalogHasErrorRef.current = false;

    const unsubCatalog = cloudRepository.subscribePublicCatalog(
      (cloudVehicles) => {
        if (cancelled) return;
        setCarsSyncError(null);
        cloudVehiclesSyncedRef.current = true;
        setIsCloudCatalogEmpty(cloudVehicles.length === 0);
        setDb((prev) => ({
          ...prev,
          vehicles: cloudVehicles,
          updatedAt: new Date().toISOString(),
        }));
      },
      (cloudTrips) => {
        if (cancelled) return;
        setTripsSyncError(null);
        cloudTripsSyncedRef.current = true;
        setDb((prev) => ({
          ...prev,
          trips: cloudTrips,
          updatedAt: new Date().toISOString(),
        }));
      },
      (err, source) => {
        if (cancelled) return;
        catalogHasErrorRef.current = true;
        if (source === 'cars') setCarsSyncError(err.message);
        else setTripsSyncError(err.message);
      }
    );

    return () => {
      cancelled = true;
      unsubCatalog();
    };
  }, [catalogSyncNonce]);

  // Firebase Auth session listener (strictly authoritative in Cloud mode)
  useEffect(() => {
    if (!cloudRepository.isEnabled()) return;
    appRepository.stripLocalPasswords();

    let cancelled = false;

    const unsubAuth = cloudRepository.subscribeAuth((fbUser) => {
      if (!fbUser) {
        appRepository.clearUserSession();
        setFirebaseAuthUid(null);
        setCloudAdminsSynced(false);
        setCurrentUser(null);
        setAdminOpen(false);
        setExplicitNotifications([]);
        setNotifReadIds([]);
        setNotifDismissedIds([]);
        setDb((prev) => ({
          ...prev,
          bookings: [],
          updatedAt: new Date().toISOString(),
        }));
        return;
      }

      setFirebaseAuthUid(fbUser.uid);

      if (catalogHasErrorRef.current) {
        catalogHasErrorRef.current = false;
        setCatalogSyncNonce((n) => n + 1);
      }

      void cloudRepository
        .syncFirebaseUser(
          fbUser,
          fbUser.providerData.some((p) => p.providerId === 'google.com')
            ? 'google'
            : 'password'
        )
        .then((profile) => {
          if (cancelled) return;
          appRepository.saveUserSession(profile);
          setCurrentUser(profile);
          setCloudSyncError(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setCloudSyncError(mapFirebaseAuthError(err, lang));
        });
    });

    return () => {
      cancelled = true;
      unsubAuth();
    };
  }, []);

  // Real-time role-scoped Firestore subscriptions (Admin / Driver / Customer)
  useEffect(() => {
    if (
      !currentUser ||
      !shouldAttachCloudListeners({
        isCloudEnabled: cloudRepository.isEnabled(),
        currentUser,
        firebaseAuthUid,
      })
    ) {
      return;
    }

    const isPrivileged =
      currentUser.role === 'owner' ||
      currentUser.role === 'admin' ||
      currentUser.email.toLowerCase() === PRIMARY_OWNER_EMAIL ||
      isAdminUser;

    if (isPrivileged) {
      const unsubBookings = cloudRepository.subscribeAllBookings(
        (allBookings) => {
          setCloudSyncError(null);
          setDb((prev) => ({
            ...prev,
            bookings: allBookings,
            updatedAt: new Date().toISOString(),
          }));
        },
        (err) => setCloudSyncError(err.message)
      );

      const unsubAdmins = cloudRepository.subscribeAdmins(
        (cloudAdmins) => {
          setCloudAdminsSynced(true);
          if (cloudAdmins.length > 0) setAdmins(cloudAdmins);
        },
        (err) => setCloudSyncError(err.message)
      );

      const unsubDrivers = cloudRepository.subscribeDrivers(
        (cloudDrivers) => {
          setDrivers(cloudDrivers);
        },
        (err) => setCloudSyncError(err.message)
      );

      const unsubLocations = cloudRepository.subscribeActiveDriverLocations(
        (cloudLocs) => {
          setDriverLocations(cloudLocs);
        },
        (err) => setCloudSyncError(err.message)
      );

      const unsubSettlements = cloudRepository.subscribeDriverSettlements(
        (cloudSettlements) => {
          setDriverSettlements(cloudSettlements);
        },
        (err) => setCloudSyncError(err.message)
      );

      const unsubAdminNotifs = cloudRepository.subscribeAdminNotifications(
        (cloudNotifs) => {
          setExplicitNotifications((prev) => {
            const map = new Map(prev.map((n) => [n.id, n]));
            for (const n of cloudNotifs) map.set(n.id, n);
            return Array.from(map.values())
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .slice(0, 200);
          });
        },
        (err) => setCloudSyncError(err.message)
      );

      const unsubMyNotifs = cloudRepository.subscribeUserNotifications(
        currentUser.uid,
        (cloudNotifs) => {
          setExplicitNotifications((prev) => {
            const map = new Map(prev.map((n) => [n.id, n]));
            for (const n of cloudNotifs) map.set(n.id, n);
            return Array.from(map.values())
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .slice(0, 200);
          });
        },
        (err) => setCloudSyncError(err.message)
      );

      return () => {
        unsubBookings();
        unsubAdmins();
        unsubDrivers();
        unsubLocations();
        unsubSettlements();
        unsubAdminNotifs();
        unsubMyNotifs();
      };
    }

    if (currentUser.role === 'driver' || isDriverUser) {
      const unsubMyDriverProfile = cloudRepository.subscribeMyDriverProfile(
        currentUser.email,
        (driverDoc) => {
          if (!driverDoc) return;
          setDrivers((prev) => {
            const emailLower = driverDoc.email.toLowerCase();
            return [driverDoc, ...prev.filter((d) => d.email.toLowerCase() !== emailLower)];
          });
        }
      );

      const unsubDriverBookings = cloudRepository.subscribeDriverBookings(
        currentUser.uid,
        currentUser.email,
        (assignedBookings) => {
          setDb((prev) => ({
            ...prev,
            bookings: assignedBookings,
            updatedAt: new Date().toISOString(),
          }));
        },
        (err) => setCloudSyncError(err.message)
      );

      const unsubDriverNotifs = cloudRepository.subscribeDriverNotifications(
        currentUser.uid,
        currentUser.email,
        (cloudNotifs) => {
          setExplicitNotifications((prev) => {
            const map = new Map(prev.map((n) => [n.id, n]));
            for (const n of cloudNotifs) map.set(n.id, n);
            return Array.from(map.values())
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .slice(0, 200);
          });
        },
        (err) => setCloudSyncError(err.message)
      );

      const unsubOwnLocation = cloudRepository.subscribeDriverLocation(
        currentUser.uid,
        (loc) => {
          if (!loc) return;
          setDriverLocations((prev) => [
            loc,
            ...prev.filter((item) => item.driverId !== loc.driverId),
          ]);
        }
      );

      const unsubMySettlements = cloudRepository.subscribeMyDriverSettlements(
        currentUser.email,
        (mySettlements) => {
          setDriverSettlements(mySettlements);
        }
      );

      return () => {
        unsubMyDriverProfile();
        unsubDriverBookings();
        unsubDriverNotifs();
        unsubOwnLocation();
        unsubMySettlements();
      };
    }

    const unsubMyBookings = cloudRepository.subscribeUserBookings(
      currentUser.uid,
      (myBookings) => {
        setDb((prev) => ({
          ...prev,
          bookings: myBookings,
          updatedAt: new Date().toISOString(),
        }));
      },
      (err) => setCloudSyncError(err.message)
    );

    const unsubUserNotifs = cloudRepository.subscribeUserNotifications(
      currentUser.uid,
      (cloudNotifs) => {
        setExplicitNotifications((prev) => {
          const map = new Map(prev.map((n) => [n.id, n]));
          for (const n of cloudNotifs) map.set(n.id, n);
          return Array.from(map.values())
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .slice(0, 200);
        });
      },
      (err) => setCloudSyncError(err.message)
    );

    return () => {
      unsubMyBookings();
      unsubUserNotifs();
    };
  }, [
    firebaseAuthUid,
    cloudSyncNonce,
    currentUser?.uid,
    currentUser?.email,
    currentUser?.role,
    currentUser?.provider,
    isAdminUser,
    isDriverUser,
  ]);

  const handleInstallAction = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') setInstallModalOpen(false);
      return;
    }
    setInstallModalOpen(true);
  };

  // --- Auth handlers (Firebase Auth + safe Local Demo fallback) ---

  const handleEmailSignIn = async (
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();

    if (cloudRepository.isEnabled()) {
      try {
        const profile = await cloudRepository.signInWithEmail(cleanEmail, password);
        appRepository.saveUserSession(profile);
        setCurrentUser(profile);
        setAuthPromptMessage('');
        return { ok: true };
      } catch (err) {
        // When Firebase IS configured, never silently downgrade to a local-only demo owner session
        // (that previously caused admin car edits to never sync to users on other devices).
        return { ok: false, error: mapFirebaseAuthError(err, lang) };
      }
    }

    // Local Demo Mode
    if (cleanEmail === DEMO_ADMIN_EMAIL && password === DEMO_ADMIN_PASS) {
      const demoOwner: UserProfile = {
        uid: 'demo-owner',
        email: DEMO_ADMIN_EMAIL,
        displayName: 'Ever New EV Owner',
        photoUrl: DEFAULT_USER_AVATAR_URL,
        role: 'owner',
        provider: 'demo',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      appRepository.saveUserSession(demoOwner);
      setCurrentUser(demoOwner);
      setAuthPromptMessage('');
      return { ok: true };
    }

    const found = appRepository
      .loadLocalUsers()
      .find((u) => u.email.toLowerCase() === cleanEmail && u.password === password);
    if (!found) {
      return { ok: false, error: t.admin.invalidCreds };
    }
    const { password: _pw, ...profile } = found;
    const matchedAdmin = admins.find((a) => a.active && a.email.toLowerCase() === cleanEmail);
    const matchedDriver = drivers.find((d) => d.active && d.email.toLowerCase() === cleanEmail);
    const role: UserProfile['role'] =
      cleanEmail === PRIMARY_OWNER_EMAIL
        ? 'owner'
        : matchedAdmin
          ? matchedAdmin.role
          : matchedDriver
            ? 'driver'
            : 'user';
    const synced = {
      ...profile,
      uid: matchedDriver?.authUid || profile.uid,
      role,
    };
    appRepository.saveUserSession(synced);
    setCurrentUser(synced);
    setAdminOpen(false);
    setAuthPromptMessage('');
    return { ok: true };
  };

  const handleEmailRegister = async (
    email: string,
    password: string,
    displayName: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();

    if (cloudRepository.isEnabled()) {
      try {
        const profile = await cloudRepository.registerWithEmail(
          cleanEmail,
          password,
          displayName
        );
        appRepository.saveUserSession(profile);
        setCurrentUser(profile);
        setAuthPromptMessage('');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: mapFirebaseAuthError(err, lang),
        };
      }
    }

    const now = new Date().toISOString();
    const matchedAdmin = admins.find((a) => a.active && a.email.toLowerCase() === cleanEmail);
    const matchedDriver = drivers.find((d) => d.active && d.email.toLowerCase() === cleanEmail);
    const role: UserProfile['role'] =
      cleanEmail === PRIMARY_OWNER_EMAIL
        ? 'owner'
        : matchedAdmin
          ? matchedAdmin.role
          : matchedDriver
            ? 'driver'
            : 'user';
    const profile: UserProfile = {
      uid: matchedDriver?.authUid || `usr-${Date.now()}`,
      email: cleanEmail,
      displayName: displayName.trim() || cleanEmail.split('@')[0],
      photoUrl: DEFAULT_USER_AVATAR_URL,
      role,
      provider: 'demo',
      createdAt: now,
      updatedAt: now,
    };
    appRepository.saveLocalUser(profile, password);
    appRepository.saveUserSession(profile);
    setCurrentUser(profile);
    setAuthPromptMessage('');
    return { ok: true };
  };

  const handleGoogleSignIn = async (): Promise<{ ok: boolean; error?: string }> => {
    if (!cloudRepository.isEnabled()) {
      return {
        ok: false,
        error:
          lang === 'my'
            ? 'Google Sign-In သုံးရန် Vercel တွင် VITE_FIREBASE_* keys ထည့်သွင်းပါ။'
            : 'Configure VITE_FIREBASE_* env vars in Vercel to enable Google Sign-In.',
      };
    }
    try {
      const profile = await cloudRepository.signInWithGoogle();
      appRepository.saveUserSession(profile);
      setCurrentUser(profile);
      setAuthPromptMessage('');
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: mapFirebaseAuthError(err, lang),
      };
    }
  };

  const handleSignOut = () => {
    if (cloudRepository.isEnabled()) {
      void cloudRepository.signOutUser().catch(() => {});
      setDb((prev) => ({
        ...prev,
        bookings: [],
        updatedAt: new Date().toISOString(),
      }));
    }
    appRepository.clearUserSession();
    setCloudAdminsSynced(false);
    setCurrentUser(null);
    setAdminOpen(false);
    setExplicitNotifications([]);
    setNotifReadIds([]);
    setNotifDismissedIds([]);
    browserNotifBaselineKeyRef.current = null;
    seenBrowserNotifIdsRef.current.clear();
  };

  const handleSendPasswordReset = async (
    targetEmail: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const clean = targetEmail.trim().toLowerCase();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      return {
        ok: false,
        error:
          lang === 'my'
            ? 'မှန်ကန်သော အီးမေးလ် ထည့်သွင်းပါ။'
            : 'Please enter a valid email address.',
      };
    }
    if (!cloudRepository.isEnabled()) {
      return {
        ok: false,
        error:
          lang === 'my'
            ? 'စကားဝှက်ပြန်လည်သတ်မှတ်ရန် Firebase Auth ချိတ်ဆက်ထားရန် လိုအပ်ပါသည်။'
            : 'Password reset emails require Firebase Authentication.',
      };
    }
    try {
      await cloudRepository.sendPasswordReset(clean);
      return { ok: true };
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      // Avoid leaking whether an email exists on standard auth/user-not-found
      if (code === 'auth/user-not-found') {
        return { ok: true };
      }
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Could not send reset email.',
      };
    }
  };

  const handleRequireAuth = (contextLabel?: string) => {
    setAuthRequiredState({ open: true, context: contextLabel });
  };

  const handleGoToAuth = (mode: 'signin' | 'signup') => {
    const context = authRequiredState.context;
    setAuthRequiredState({ open: false });
    setSelectedTripId(null);
    setProfileAuthMode(mode);
    setAuthPromptMessage(
      lang === 'my'
        ? context
          ? `${context} မှာယူရန် အကောင့်ဖွင့်ပြီး သို့မဟုတ် ဝင်ရောက်ပါ။`
          : 'ဘိုကင်မှာယူရန် အကောင့်ဖွင့်ပြီး သို့မဟုတ် ဝင်ရောက်ပါ။'
        : context
          ? `Sign in or create an account to book ${context}.`
          : 'Sign in or create an account to complete your booking.'
    );
    setAdminOpen(false);
    setActiveTab('profile');
  };

  const handleUpdateDisplayName = async (
    nextName: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Please sign in first.' };
    const clean = nextName.trim();
    if (!clean) {
      return {
        ok: false,
        error: lang === 'my' ? 'အမည် ထည့်သွင်းပါ။' : 'Display name cannot be empty.',
      };
    }

    if (cloudRepository.isEnabled() && currentUser.provider !== 'demo') {
      try {
        const updated = await cloudRepository.updateUserDisplayName(currentUser, clean);
        appRepository.saveUserSession(updated);
        setCurrentUser(updated);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not update display name.',
        };
      }
    }

    const updated: UserProfile = {
      ...currentUser,
      displayName: clean,
      updatedAt: new Date().toISOString(),
    };
    const localList = appRepository.loadLocalUsers();
    const existingLocal = localList.find(
      (u) => u.email.toLowerCase() === currentUser.email.toLowerCase()
    );
    if (existingLocal) {
      appRepository.saveLocalUser(updated, existingLocal.password);
    }
    appRepository.saveUserSession(updated);
    setCurrentUser(updated);
    return { ok: true };
  };

  const handleChangePassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Please sign in first.' };
    if (newPassword.length < 6) {
      return {
        ok: false,
        error:
          lang === 'my'
            ? 'စကားဝှက်အသစ်သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။'
            : 'New password must be at least 6 characters.',
      };
    }

    if (cloudRepository.isEnabled() && currentUser.provider === 'password') {
      try {
        await cloudRepository.changeUserPassword(currentPassword, newPassword);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not update password.',
        };
      }
    }

    return appRepository.updateLocalUserPassword(
      currentUser.email,
      currentPassword,
      newPassword
    );
  };

  // --- Notification & offline helpers ---

  const requireOnlineForCloud = (): { ok: false; error: string } | null => {
    if (!isOnline && cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      return {
        ok: false,
        error:
          lang === 'my'
            ? 'အင်တာနက် ချိတ်ဆက်မှု မရှိပါ — Cloud ဘိုကင်သိမ်းဆည်းရန် အွန်လိုင်းပြန်ချိတ်ပါ။'
            : 'You are offline — reconnect to the internet to submit or update Cloud bookings.',
      };
    }
    return null;
  };

  const pushNotifications = async (list: AppNotification[]): Promise<void> => {
    if (list.length === 0) return;
    setExplicitNotifications((prev) => {
      const map = new Map(prev.map((item) => [item.id, item]));
      for (const notif of list) map.set(notif.id, notif);
      return Array.from(map.values())
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 200);
    });
    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      const res = await cloudRepository.saveNotifications(list);
      if ((res.permissionDenied || res.failed > 0) && res.firstError) {
        setCloudSyncError(res.firstError);
      }
    }
  };

  const handleMarkNotificationRead = (notifId: string) => {
    setNotifReadIds((prev) => (prev.includes(notifId) ? prev : [...prev, notifId]));
    setExplicitNotifications((prev) =>
      prev.map((n) => (n.id === notifId ? { ...n, read: true } : n))
    );
    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      void cloudRepository.markNotificationRead(notifId, true);
    }
  };

  const handleMarkAllNotificationsRead = (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    setNotifReadIds((prev) => Array.from(new Set([...prev, ...ids])));
    setExplicitNotifications((prev) =>
      prev.map((n) => (idSet.has(n.id) ? { ...n, read: true } : n))
    );
    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      for (const id of ids.slice(0, 30)) {
        void cloudRepository.markNotificationRead(id, true);
      }
    }
  };

  const handleDismissNotification = (notifId: string) => {
    setNotifDismissedIds((prev) =>
      prev.includes(notifId) ? prev : [...prev, notifId]
    );
    setExplicitNotifications((prev) => prev.filter((n) => n.id !== notifId));
    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      void cloudRepository.deleteNotification(notifId);
    }
  };

  // --- Booking handlers (awaited atomic transactions on Firestore Spark) ---

  const handleConfirmSeatBooking = async (payload: {
    trip: Trip;
    seatIds: string[];
    passengerName: string;
    passengerPhone: string;
    pickupPoint: string;
    dropoffPoint: string;
    paymentMethod: PaymentMethod;
    paymentNote: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) {
      handleRequireAuth(
        lang === 'my' ? 'ထိုင်ခုံလက်မှတ်' : `${payload.seatIds.length} seat(s)`
      );
      return { ok: false, error: 'Please sign in or create an account to book.' };
    }
    const offlineErr = requireOnlineForCloud();
    if (offlineErr) return offlineErr;
    const cleanPhone = payload.passengerPhone.trim();
    if (cleanPhone.length < 6) {
      return {
        ok: false,
        error:
          lang === 'my'
            ? 'ဖုန်းနံပါတ် အနည်းဆုံး ၆ လုံး ထည့်သွင်းပါ။'
            : 'Please enter a valid phone number (at least 6 digits).',
      };
    }

    const vehicle = db.vehicles.find((v) => v.id === payload.trip.vehicleId);
    if (!vehicle) return { ok: false, error: 'Vehicle not found.' };

    const check = canBookSeats(
      payload.trip,
      payload.seatIds,
      db.bookings,
      vehicle.layout
    );
    const minPrebook = getMinPrebookDate();
    if (payload.trip.date < minPrebook) {
      return {
        ok: false,
        error:
          lang === 'my'
            ? 'ကြိုတင်ဘိုကင်သည် မနက်ဖြန်မှစတင်၍သာ မှာယူနိုင်ပါသည်။'
            : 'Pre-bookings start from tomorrow onwards. Please choose another day.',
      };
    }

    if (!check.ok) return { ok: false, error: check.reason };

    const totalFare = calculateSeatsTotal(
      payload.seatIds,
      vehicle.layout,
      payload.trip.pricing
    );

    const resolvedRoute = resolveRouteConfig(
      payload.trip.route,
      payload.trip.originCityId,
      payload.trip.destinationCityId
    );

    const booking: Booking = {
      id: generateUniqueEntityId('bk'),
      referenceCode: generateReferenceCode('EVS'),
      type: 'seat',
      route: resolvedRoute.id,
      originCityId: resolvedRoute.originCityId,
      destinationCityId: resolvedRoute.destinationCityId,
      date: payload.trip.date,
      time: normalizeTimeHHmm(payload.trip.departureTime),
      tripId: payload.trip.id,
      vehicleId: vehicle.id,
      seatIds: payload.seatIds,
      passengerName: payload.passengerName.trim(),
      passengerPhone: cleanPhone,
      pickupPoint: payload.pickupPoint.trim(),
      dropoffPoint: payload.dropoffPoint.trim(),
      paymentMethod: isPaymentMethodEnabled(payload.paymentMethod)
        ? payload.paymentMethod
        : DEFAULT_PAYMENT_METHOD,
      paymentNote: payload.paymentNote.trim() || undefined,
      paymentStatus: 'unpaid',
      totalFareMmk: totalFare,
      status: 'Pending',
      dispatchStatus: 'unassigned',
      userId: currentUser.uid,
      userEmail: currentUser.email,
      createdAt: new Date().toISOString(),
    };

    if (cloudRepository.isEnabled() && currentUser.provider !== 'demo') {
      try {
        await cloudRepository.createSeatBookingTx(booking, payload.trip.id);
        setCloudSyncError(null);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Booking failed to save. Please try again.';
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    setDb((prev) => ({
      ...prev,
      bookings: [booking, ...prev.bookings],
      trips: prev.trips.map((tr) =>
        tr.id === payload.trip.id
          ? {
              ...tr,
              bookedSeatIds: Array.from(
                new Set([...(tr.bookedSeatIds ?? []), ...payload.seatIds])
              ),
            }
          : tr
      ),
    }));

    setSelectedTripId(null);
    setTicketModalState({ booking, mode: 'pending' });
    const adminNotif = buildAdminBookingNotification(
      booking,
      vehicle,
      currentUser.uid,
      booking.createdAt
    );
    await pushNotifications([adminNotif]);
    return { ok: true };
  };

  const handleConfirmCharterBooking = async (payload: {
    vehicle: Vehicle;
    route: RouteId;
    date: string;
    time: string;
    passengerName: string;
    passengerPhone: string;
    pickupPoint: string;
    dropoffPoint: string;
    paymentMethod: PaymentMethod;
    paymentNote: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) {
      handleRequireAuth(payload.vehicle.model);
      return { ok: false, error: 'Please sign in or create an account to book.' };
    }
    const offlineErr = requireOnlineForCloud();
    if (offlineErr) return offlineErr;
    const cleanPhone = payload.passengerPhone.trim();
    if (cleanPhone.length < 6) {
      return {
        ok: false,
        error:
          lang === 'my'
            ? 'ဖုန်းနံပါတ် အနည်းဆုံး ၆ လုံး ထည့်သွင်းပါ။'
            : 'Please enter a valid phone number (at least 6 digits).',
      };
    }

    const minPrebook = getMinPrebookDate();
    if (payload.date < minPrebook) {
      return {
        ok: false,
        error:
          lang === 'my'
            ? 'ကားငှားကြိုတင်ဘိုကင်သည် မနက်ဖြန်မှစတင်၍သာ မှာယူနိုင်ပါသည်။'
            : 'Charter pre-bookings start from tomorrow onwards. Please choose another day.',
      };
    }

    const normalizedTime = normalizeTimeHHmm(payload.time);
    const availability = checkVehicleCharterAvailability(
      payload.vehicle.id,
      payload.date,
      normalizedTime,
      db.trips,
      db.bookings
    );
    if (!availability.available) {
      return {
        ok: false,
        error: `Conflict detected: ${availability.conflict?.label ?? 'Unavailable'}`,
      };
    }

    const resolvedRoute = resolveRouteConfig(payload.route);

    const booking: Booking = {
      id: generateUniqueEntityId('bk'),
      referenceCode: generateReferenceCode('EVC'),
      type: 'charter',
      route: resolvedRoute.id,
      originCityId: resolvedRoute.originCityId,
      destinationCityId: resolvedRoute.destinationCityId,
      date: payload.date,
      time: normalizedTime,
      vehicleId: payload.vehicle.id,
      seatIds: [],
      passengerName: payload.passengerName.trim(),
      passengerPhone: cleanPhone,
      pickupPoint: payload.pickupPoint.trim(),
      dropoffPoint: payload.dropoffPoint.trim(),
      paymentMethod: isPaymentMethodEnabled(payload.paymentMethod)
        ? payload.paymentMethod
        : DEFAULT_PAYMENT_METHOD,
      paymentNote: payload.paymentNote.trim() || undefined,
      paymentStatus: 'unpaid',
      totalFareMmk: payload.vehicle.charterPriceMmk,
      status: 'Pending',
      dispatchStatus: 'unassigned',
      userId: currentUser.uid,
      userEmail: currentUser.email,
      createdAt: new Date().toISOString(),
    };

    if (cloudRepository.isEnabled() && currentUser.provider !== 'demo') {
      try {
        await cloudRepository.createCharterBookingTx(booking, payload.vehicle.id);
        setCloudSyncError(null);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Charter failed to save. Please try again.';
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    setDb((prev) => ({
      ...prev,
      bookings: [booking, ...prev.bookings],
      vehicles: prev.vehicles.map((v) =>
        v.id === payload.vehicle.id
          ? {
              ...v,
              activeSlots: [
                ...(v.activeSlots ?? []),
                {
                  bookingId: booking.id,
                  type: 'charter',
                  date: booking.date,
                  time: booking.time,
                  route: booking.route,
                  label: `Charter ${booking.time}`,
                },
              ],
            }
          : v
      ),
    }));

    setTicketModalState({ booking, mode: 'pending' });
    const adminNotif = buildAdminBookingNotification(
      booking,
      payload.vehicle,
      currentUser.uid,
      booking.createdAt
    );
    await pushNotifications([adminNotif]);
    return { ok: true };
  };

  // --- Admin handlers (awaited Firestore mutations + error surfacing + cross-device fleet seeding) ---

  const formatSyncErr = (err: unknown, fallback: string) =>
    err instanceof Error ? err.message : fallback;

  const handleUpdateBookingStatus = async (
    booking: Booking,
    status: BookingStatus
  ): Promise<AdminMutationResult> => {
    const offlineErr = requireOnlineForCloud();
    if (offlineErr) return offlineErr;

    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      try {
        await cloudRepository.updateBookingStatusTx(booking, status);
        setCloudSyncError(null);
      } catch (err) {
        const msg = formatSyncErr(err, 'Could not update booking status in Firestore.');
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    const isCancelling = status === 'Cancelled' && booking.status !== 'Cancelled';
    const isReleasingCharter =
      booking.type === 'charter' &&
      (status === 'Cancelled' || status === 'Completed') &&
      booking.status !== 'Cancelled' &&
      booking.status !== 'Completed';
    const nowIso = new Date().toISOString();
    const updatedBooking: Booking = {
      ...booking,
      status,
      ...(status === 'Confirmed' && !booking.approvedAt ? { approvedAt: nowIso } : {}),
      ...(status === 'Picked Up' && !booking.pickedUpAt ? { pickedUpAt: nowIso } : {}),
      ...(status === 'Completed' && !booking.completedAt ? { completedAt: nowIso } : {}),
      dispatchStatus:
        status === 'Completed'
          ? 'completed'
          : status === 'Picked Up'
            ? 'picked_up'
            : booking.dispatchStatus,
    };

    setDb((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => (b.id === booking.id ? updatedBooking : b)),
      trips:
        isCancelling && booking.type === 'seat' && booking.tripId
          ? prev.trips.map((tr) =>
              tr.id === booking.tripId
                ? {
                    ...tr,
                    bookedSeatIds: (tr.bookedSeatIds ?? []).filter(
                      (s) => !booking.seatIds.includes(s)
                    ),
                  }
                : tr
            )
          : prev.trips,
      vehicles: isReleasingCharter
        ? prev.vehicles.map((v) =>
            v.id === booking.vehicleId
              ? {
                  ...v,
                  activeSlots: (v.activeSlots ?? []).filter(
                    (s) => s.bookingId !== booking.id
                  ),
                }
              : v
          )
        : prev.vehicles,
    }));

    const veh = db.vehicles.find((v) => v.id === booking.vehicleId);
    const toNotify: AppNotification[] = [];

    if (booking.userId && booking.userId !== 'counter-walkin') {
      const userKind =
        status === 'Confirmed'
          ? 'booking_confirmed'
          : status === 'Cancelled'
            ? 'booking_cancelled'
            : status === 'Picked Up'
              ? 'driver_picked_up'
              : status === 'Completed'
                ? 'trip_completed'
                : null;
      if (userKind) {
        toNotify.push(
          buildUserBookingNotification(updatedBooking, userKind, veh, currentUser?.uid, nowIso)
        );
      }
    }

    if (
      isCancelling &&
      (booking.assignedDriverId || booking.assignedDriverEmail)
    ) {
      toNotify.push(
        buildDriverCancelledNotification(updatedBooking, {
          targetDriverId: booking.assignedDriverId,
          targetDriverEmail: booking.assignedDriverEmail,
          vehicle: veh,
          actorUid: currentUser?.uid,
          nowIso,
        })
      );
    }

    await pushNotifications(toNotify);
    return { ok: true };
  };

  const handleConfirmPayment = async (
    booking: Booking
  ): Promise<AdminMutationResult> => {
    const offlineErr = requireOnlineForCloud();
    if (offlineErr) return offlineErr;

    const adminEmail = currentUser?.email ?? PRIMARY_OWNER_EMAIL;
    let paidAt = new Date().toISOString();
    let nextStatus: BookingStatus =
      booking.status === 'Pending' ? 'Confirmed' : booking.status;

    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      try {
        const confirmed = await cloudRepository.confirmBookingPayment(booking, adminEmail);
        setCloudSyncError(null);
        paidAt = confirmed.paidAt;
        nextStatus = confirmed.nextStatus;
      } catch (err) {
        const msg = formatSyncErr(err, 'Could not confirm payment in Firestore.');
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    const updatedBooking: Booking = {
      ...booking,
      paymentStatus: 'paid',
      paidAt,
      paidConfirmedBy: adminEmail,
      status: nextStatus,
      ...(booking.status === 'Pending' && !booking.approvedAt ? { approvedAt: paidAt } : {}),
    };

    setDb((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => (b.id === booking.id ? updatedBooking : b)),
    }));

    const veh = db.vehicles.find((v) => v.id === booking.vehicleId);
    const toNotify: AppNotification[] = [];
    if (booking.userId && booking.userId !== 'counter-walkin') {
      toNotify.push(
        buildUserBookingNotification(
          updatedBooking,
          'payment_confirmed',
          veh,
          currentUser?.uid,
          paidAt
        )
      );
    }
    if (booking.status === 'Pending' && nextStatus === 'Confirmed') {
      const driverSnap =
        booking.assignedDriverId || booking.assignedDriverEmail
          ? {
              assignedDriverId: booking.assignedDriverId,
              assignedDriverEmail: booking.assignedDriverEmail,
            }
          : resolveAssignedDriverSnapshot(veh, drivers);
      if (driverSnap.assignedDriverId || driverSnap.assignedDriverEmail) {
        toNotify.push(
          buildDriverDispatchNotification(updatedBooking, {
            targetDriverId: driverSnap.assignedDriverId,
            targetDriverEmail: driverSnap.assignedDriverEmail,
            vehicle: veh,
            actorUid: currentUser?.uid,
            nowIso: paidAt,
          })
        );
      }
    }
    await pushNotifications(toNotify);
    return { ok: true };
  };

  const syncDriversForVehicleLink = async (vehicle: Vehicle) => {
    const targetEmail =
      vehicle.driverSource === 'account'
        ? vehicle.assignedDriverEmail?.trim().toLowerCase()
        : undefined;
    const targetId =
      vehicle.driverSource === 'account' ? vehicle.assignedDriverId : undefined;
    const isCloudActive = cloudRepository.isEnabled() && currentUser?.provider !== 'demo';
    const modifiedDrivers: DriverProfile[] = [];

    setDrivers((prev) =>
      prev.map((d) => {
        const matchesTarget =
          vehicle.driverSource === 'account' &&
          ((targetEmail && d.email.toLowerCase() === targetEmail) ||
            (targetId && (d.authUid === targetId || d.id === targetId)));
        if (matchesTarget && d.assignedVehicleId !== vehicle.id) {
          const next = { ...d, assignedVehicleId: vehicle.id, updatedAt: new Date().toISOString() };
          modifiedDrivers.push(next);
          return next;
        }
        if (!matchesTarget && d.assignedVehicleId === vehicle.id) {
          const next = { ...d, assignedVehicleId: undefined, updatedAt: new Date().toISOString() };
          modifiedDrivers.push(next);
          return next;
        }
        return d;
      })
    );

    if (isCloudActive && modifiedDrivers.length > 0) {
      await Promise.all(
        modifiedDrivers.map((d) => cloudRepository.saveDriver(d).catch(() => {}))
      );
    }
  };

  const handleAddVehicle = async (vehicle: Vehicle): Promise<AdminMutationResult> => {
    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      try {
        await cloudRepository.saveVehicle(vehicle);
        cloudVehiclesSyncedRef.current = true;
        setIsCloudCatalogEmpty(false);
        setCarsSyncError(null);
        setCloudSyncError(null);
      } catch (err) {
        const msg = formatSyncErr(err, 'Failed to save vehicle to Firestore.');
        setCarsSyncError(msg);
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    setDb((prev) => ({
      ...prev,
      vehicles: [...prev.vehicles.filter((v) => v.id !== vehicle.id), vehicle],
    }));
    await syncDriversForVehicleLink(vehicle);
    return { ok: true };
  };

  const handleUpdateVehicle = async (vehicle: Vehicle): Promise<AdminMutationResult> => {
    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      try {
        await cloudRepository.saveVehicle(vehicle);
        cloudVehiclesSyncedRef.current = true;
        setIsCloudCatalogEmpty(false);
        setCarsSyncError(null);
        setCloudSyncError(null);
      } catch (err) {
        const msg = formatSyncErr(err, 'Failed to update vehicle in Firestore.');
        setCarsSyncError(msg);
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    setDb((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) => (v.id === vehicle.id ? vehicle : v)),
    }));
    await syncDriversForVehicleLink(vehicle);
    return { ok: true };
  };

  const handleDeleteVehicle = async (vehicleId: string): Promise<AdminMutationResult> => {
    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      try {
        await cloudRepository.deleteVehicle(vehicleId);
        setCarsSyncError(null);
        setCloudSyncError(null);
      } catch (err) {
        const msg = formatSyncErr(err, 'Failed to delete vehicle in Firestore.');
        setCarsSyncError(msg);
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    setDb((prev) => ({
      ...prev,
      vehicles: prev.vehicles.filter((v) => v.id !== vehicleId),
    }));
    const affectedDrivers: DriverProfile[] = [];
    setDrivers((prev) =>
      prev.map((d) => {
        if (d.assignedVehicleId !== vehicleId) return d;
        const next = { ...d, assignedVehicleId: undefined, updatedAt: new Date().toISOString() };
        affectedDrivers.push(next);
        return next;
      })
    );
    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo' && affectedDrivers.length > 0) {
      await Promise.all(affectedDrivers.map((d) => cloudRepository.saveDriver(d).catch(() => {})));
    }
    return { ok: true };
  };

  const handlePublishTrip = async (trip: Trip): Promise<AdminMutationResult> => {
    const normalizedTrip: Trip = { ...trip, departureTime: normalizeTimeHHmm(trip.departureTime) };
    const nextTrips = [...db.trips.filter((tr) => tr.id !== normalizedTrip.id), normalizedTrip];
    const targetVeh = db.vehicles.find((v) => v.id === normalizedTrip.vehicleId);
    const updatedSlots = targetVeh
      ? syncVehicleActiveSlots(targetVeh, nextTrips, db.bookings)
      : undefined;

    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      try {
        await cloudRepository.saveTrip(normalizedTrip);
        if (targetVeh && updatedSlots) {
          await cloudRepository.syncVehicleActiveSlots(targetVeh.id, updatedSlots);
        }
        cloudTripsSyncedRef.current = true;
        setTripsSyncError(null);
        setCloudSyncError(null);
      } catch (err) {
        const msg = formatSyncErr(err, 'Failed to publish trip to Firestore.');
        setTripsSyncError(msg);
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    setDb((prev) => ({
      ...prev,
      trips: nextTrips,
      vehicles: prev.vehicles.map((v) =>
        v.id === normalizedTrip.vehicleId && updatedSlots
          ? { ...v, activeSlots: updatedSlots }
          : v
      ),
    }));
    return { ok: true };
  };

  const handleUpdateTrip = async (trip: Trip): Promise<AdminMutationResult> => {
    const normalizedTrip: Trip = { ...trip, departureTime: normalizeTimeHHmm(trip.departureTime) };
    const nextTrips = db.trips.map((tr) => (tr.id === normalizedTrip.id ? normalizedTrip : tr));
    const targetVeh = db.vehicles.find((v) => v.id === normalizedTrip.vehicleId);
    const updatedSlots = targetVeh
      ? syncVehicleActiveSlots(targetVeh, nextTrips, db.bookings)
      : undefined;

    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      try {
        await cloudRepository.saveTrip(normalizedTrip);
        if (targetVeh && updatedSlots) {
          await cloudRepository.syncVehicleActiveSlots(targetVeh.id, updatedSlots);
        }
        cloudTripsSyncedRef.current = true;
        setTripsSyncError(null);
        setCloudSyncError(null);
      } catch (err) {
        const msg = formatSyncErr(err, 'Failed to update trip in Firestore.');
        setTripsSyncError(msg);
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    setDb((prev) => ({
      ...prev,
      trips: nextTrips,
      vehicles: prev.vehicles.map((v) =>
        v.id === normalizedTrip.vehicleId && updatedSlots
          ? { ...v, activeSlots: updatedSlots }
          : v
      ),
    }));
    return { ok: true };
  };

  const handleAdminSellSeats = async (payload: {
    trip: Trip;
    seatIds: string[];
    passengerName: string;
    passengerPhone: string;
    pickupPoint: string;
    dropoffPoint: string;
    paymentMethod: PaymentMethod;
    paymentNote: string;
    markAsPaid: boolean;
  }): Promise<AdminMutationResult> => {
    const offlineErr = requireOnlineForCloud();
    if (offlineErr) return offlineErr;
    const cleanPhone = payload.passengerPhone.trim();
    if (cleanPhone.length < 6) {
      return {
        ok: false,
        error:
          lang === 'my'
            ? 'ဖုန်းနံပါတ် အနည်းဆုံး ၆ လုံး ထည့်သွင်းပါ။'
            : 'Please enter a valid phone number (at least 6 digits).',
      };
    }
    const vehicle = db.vehicles.find((v) => v.id === payload.trip.vehicleId);
    if (!vehicle) return { ok: false, error: 'Vehicle not found.' };

    const check = canBookSeats(
      payload.trip,
      payload.seatIds,
      db.bookings,
      vehicle.layout
    );
    if (!check.ok) {
      return { ok: false, error: check.reason ?? 'Selected seats are no longer available.' };
    }

    const totalFare = calculateSeatsTotal(
      payload.seatIds,
      vehicle.layout,
      payload.trip.pricing
    );
    const nowIso = new Date().toISOString();
    const adminEmail = currentUser?.email ?? PRIMARY_OWNER_EMAIL;

    const resolvedRoute = resolveRouteConfig(
      payload.trip.route,
      payload.trip.originCityId,
      payload.trip.destinationCityId
    );

    const driverSnap = resolveAssignedDriverSnapshot(vehicle, drivers);
    const hasAssignedDriver = !!(driverSnap.assignedDriverId || driverSnap.assignedDriverEmail);

    const booking: Booking = {
      id: generateUniqueEntityId('bk'),
      referenceCode: generateReferenceCode('EVS'),
      type: 'seat',
      route: resolvedRoute.id,
      originCityId: resolvedRoute.originCityId,
      destinationCityId: resolvedRoute.destinationCityId,
      date: payload.trip.date,
      time: normalizeTimeHHmm(payload.trip.departureTime),
      tripId: payload.trip.id,
      vehicleId: vehicle.id,
      seatIds: payload.seatIds,
      passengerName: payload.passengerName.trim(),
      passengerPhone: cleanPhone,
      pickupPoint: payload.pickupPoint.trim(),
      dropoffPoint: payload.dropoffPoint.trim(),
      paymentMethod: isPaymentMethodEnabled(payload.paymentMethod)
        ? payload.paymentMethod
        : DEFAULT_PAYMENT_METHOD,
      paymentNote: payload.paymentNote.trim() || undefined,
      paymentStatus: payload.markAsPaid ? 'paid' : 'unpaid',
      paidAt: payload.markAsPaid ? nowIso : undefined,
      paidConfirmedBy: payload.markAsPaid ? adminEmail : undefined,
      totalFareMmk: totalFare,
      status: 'Confirmed',
      dispatchStatus: hasAssignedDriver ? 'assigned' : 'unassigned',
      ...driverSnap,
      approvedAt: nowIso,
      assignedAt: hasAssignedDriver ? nowIso : undefined,
      userId: 'counter-walkin',
      createdAt: nowIso,
    };

    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      try {
        await cloudRepository.createSeatBookingTx(booking, payload.trip.id);
        setCloudSyncError(null);
      } catch (err) {
        const msg = formatSyncErr(err, 'Could not save counter seat sale to Firestore.');
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    setDb((prev) => ({
      ...prev,
      bookings: [booking, ...prev.bookings],
      trips: prev.trips.map((tr) =>
        tr.id === payload.trip.id
          ? {
              ...tr,
              bookedSeatIds: Array.from(
                new Set([...(tr.bookedSeatIds ?? []), ...payload.seatIds])
              ),
            }
          : tr
      ),
    }));

    if (hasAssignedDriver) {
      await pushNotifications([
        buildDriverDispatchNotification(booking, {
          targetDriverId: driverSnap.assignedDriverId,
          targetDriverEmail: driverSnap.assignedDriverEmail,
          vehicle,
          actorUid: currentUser?.uid,
          nowIso,
        }),
      ]);
    }

    return { ok: true };
  };

  const handleAdminCreateCharter = async (payload: {
    vehicle: Vehicle;
    route: RouteId;
    date: string;
    time: string;
    passengerName: string;
    passengerPhone: string;
    pickupPoint: string;
    dropoffPoint: string;
    paymentMethod: PaymentMethod;
    paymentNote: string;
    markAsPaid: boolean;
  }): Promise<AdminMutationResult> => {
    const offlineErr = requireOnlineForCloud();
    if (offlineErr) return offlineErr;
    const cleanPhone = payload.passengerPhone.trim();
    if (cleanPhone.length < 6) {
      return {
        ok: false,
        error:
          lang === 'my'
            ? 'ဖုန်းနံပါတ် အနည်းဆုံး ၆ လုံး ထည့်သွင်းပါ။'
            : 'Please enter a valid phone number (at least 6 digits).',
      };
    }

    const normalizedTime = normalizeTimeHHmm(payload.time);
    const availability = checkVehicleCharterAvailability(
      payload.vehicle.id,
      payload.date,
      normalizedTime,
      db.trips,
      db.bookings
    );
    if (!availability.available) {
      return {
        ok: false,
        error: `Conflict detected: ${availability.conflict?.label ?? 'Unavailable'}`,
      };
    }

    const resolvedRoute = resolveRouteConfig(payload.route);
    const nowIso = new Date().toISOString();
    const adminEmail = currentUser?.email ?? PRIMARY_OWNER_EMAIL;
    const driverSnap = resolveAssignedDriverSnapshot(payload.vehicle, drivers);
    const hasAssignedDriver = !!(driverSnap.assignedDriverId || driverSnap.assignedDriverEmail);

    const booking: Booking = {
      id: generateUniqueEntityId('bk'),
      referenceCode: generateReferenceCode('EVC'),
      type: 'charter',
      route: resolvedRoute.id,
      originCityId: resolvedRoute.originCityId,
      destinationCityId: resolvedRoute.destinationCityId,
      date: payload.date,
      time: normalizedTime,
      vehicleId: payload.vehicle.id,
      seatIds: [],
      passengerName: payload.passengerName.trim(),
      passengerPhone: cleanPhone,
      pickupPoint: payload.pickupPoint.trim(),
      dropoffPoint: payload.dropoffPoint.trim(),
      paymentMethod: isPaymentMethodEnabled(payload.paymentMethod)
        ? payload.paymentMethod
        : DEFAULT_PAYMENT_METHOD,
      paymentNote: payload.paymentNote.trim() || undefined,
      paymentStatus: payload.markAsPaid ? 'paid' : 'unpaid',
      paidAt: payload.markAsPaid ? nowIso : undefined,
      paidConfirmedBy: payload.markAsPaid ? adminEmail : undefined,
      totalFareMmk: payload.vehicle.charterPriceMmk,
      status: 'Confirmed',
      dispatchStatus: hasAssignedDriver ? 'assigned' : 'unassigned',
      ...driverSnap,
      approvedAt: nowIso,
      assignedAt: hasAssignedDriver ? nowIso : undefined,
      userId: 'counter-walkin',
      createdAt: nowIso,
    };

    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      try {
        await cloudRepository.createCharterBookingTx(booking, payload.vehicle.id);
        setCloudSyncError(null);
      } catch (err) {
        const msg = formatSyncErr(err, 'Could not save charter booking to Firestore.');
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    setDb((prev) => ({
      ...prev,
      bookings: [booking, ...prev.bookings],
      vehicles: prev.vehicles.map((v) =>
        v.id === payload.vehicle.id
          ? {
              ...v,
              activeSlots: [
                ...(v.activeSlots ?? []),
                {
                  bookingId: booking.id,
                  type: 'charter',
                  date: booking.date,
                  time: booking.time,
                  route: booking.route,
                  label: `Charter ${booking.time}`,
                },
              ],
            }
          : v
      ),
    }));

    if (hasAssignedDriver) {
      await pushNotifications([
        buildDriverDispatchNotification(booking, {
          targetDriverId: driverSnap.assignedDriverId,
          targetDriverEmail: driverSnap.assignedDriverEmail,
          vehicle: payload.vehicle,
          actorUid: currentUser?.uid,
          nowIso,
        }),
      ]);
    }

    return { ok: true };
  };

  const handleDeleteTrip = async (tripId: string): Promise<AdminMutationResult> => {
    const removedTrip = db.trips.find((tr) => tr.id === tripId);
    const nextTrips = db.trips.filter((tr) => tr.id !== tripId);
    const targetVeh = removedTrip
      ? db.vehicles.find((v) => v.id === removedTrip.vehicleId)
      : undefined;
    const updatedSlots = targetVeh
      ? syncVehicleActiveSlots(targetVeh, nextTrips, db.bookings)
      : undefined;

    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      try {
        await cloudRepository.deleteTrip(tripId);
        if (targetVeh && updatedSlots) {
          await cloudRepository.syncVehicleActiveSlots(targetVeh.id, updatedSlots);
        }
        setTripsSyncError(null);
        setCloudSyncError(null);
      } catch (err) {
        const msg = formatSyncErr(err, 'Failed to delete trip in Firestore.');
        setTripsSyncError(msg);
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    setDb((prev) => ({
      ...prev,
      trips: nextTrips,
      vehicles: prev.vehicles.map((v) => ({
        ...v,
        activeSlots:
          targetVeh && v.id === targetVeh.id && updatedSlots
            ? updatedSlots
            : syncVehicleActiveSlots(v, nextTrips, prev.bookings),
      })),
    }));
    return { ok: true };
  };

  const handleAddAdmin = async (
    admin: AdminAccount,
    password: string
  ): Promise<AdminMutationResult> => {
    const validated = validateStaffAccountInput({
      email: admin.email,
      displayName: admin.displayName,
      password,
    });
    if (!validated.ok) {
      return {
        ok: false,
        error: lang === 'my' ? validated.errorMy : validated.errorEn,
      };
    }

    const emailLower = validated.email;
    const normalizedAdmin: AdminAccount = {
      ...admin,
      role: emailLower === PRIMARY_OWNER_EMAIL ? 'owner' : admin.role,
      email: emailLower,
      displayName: validated.displayName,
    };

    let provisionedUid = `staff-${Date.now()}`;
    const isCloudActive = cloudRepository.isEnabled() && currentUser?.provider !== 'demo';
    if (isCloudActive) {
      try {
        const provisioned = await cloudRepository.provisionStaffAccount(
          emailLower,
          validated.password,
          validated.displayName
        );
        provisionedUid = provisioned.uid;
        await cloudRepository.saveAdmin(normalizedAdmin);
      } catch (err) {
        const mapped = mapStaffProvisionError(err, lang);
        const raw = err instanceof Error ? err.message : String(err);
        if (raw.toLowerCase().includes('permission')) {
          setCloudSyncError(mapped);
        }
        return {
          ok: false,
          error: mapped,
        };
      }
    } else {
      // Save local directory credential ONLY in offline/demo mode (never write passwords to localStorage in cloud mode)
      const now = new Date().toISOString();
      appRepository.saveLocalUser(
        {
          uid: provisionedUid,
          email: emailLower,
          displayName: validated.displayName,
          photoUrl: DEFAULT_USER_AVATAR_URL,
          role: normalizedAdmin.role,
          provider: 'demo',
          createdAt: now,
          updatedAt: now,
        },
        validated.password
      );
    }

    setAdmins((prev) => {
      const rest = prev.filter((a) => a.email.toLowerCase() !== emailLower);
      return [...rest, normalizedAdmin];
    });
    return { ok: true };
  };

  const handleDeleteAdmin = async (email: string): Promise<AdminMutationResult> => {
    const emailLower = email.toLowerCase();
    if (emailLower === PRIMARY_OWNER_EMAIL) {
      return { ok: false, error: 'Primary owner cannot be removed.' };
    }
    setAdmins((prev) => prev.filter((a) => a.email.toLowerCase() !== emailLower));
    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      try {
        await cloudRepository.deleteAdmin(emailLower);
      } catch (err) {
        return {
          ok: false,
          error: formatSyncErr(err, 'Failed to remove admin.'),
        };
      }
    }
    return { ok: true };
  };

  const handleSeedInitialData = async (): Promise<AdminMutationResult> => {
    const seed = buildSeedDatabase();
    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      try {
        await cloudRepository.seedInitialData(seed);
        cloudVehiclesSyncedRef.current = true;
        cloudTripsSyncedRef.current = true;
        setIsCloudCatalogEmpty(false);
        setCloudSyncError(null);
      } catch (err) {
        const msg = formatSyncErr(err, 'Seed failed.');
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }
    setDb(seed);
    return { ok: true };
  };

  const handleSaveDriver = async (
    driver: DriverProfile,
    password?: string
  ): Promise<AdminMutationResult> => {
    const emailLower = driver.email.trim().toLowerCase();
    const existing = drivers.find((d) => d.email.toLowerCase() === emailLower);
    const validated = validateDriverInput({
      isEdit: Boolean(existing),
      email: emailLower,
      password,
      fullName: driver.fullName,
      nrc: driver.nrc,
      licenseNumber: driver.licenseNumber,
      licenseExpiryDate: driver.licenseExpiryDate,
      phone: driver.phone,
      viberNumber: driver.viberNumber,
      address: driver.address,
      emergencyContacts: driver.emergencyContacts,
    });
    if (!validated.ok) {
      return { ok: false, error: lang === 'my' ? validated.errorMy : validated.errorEn };
    }

    let authUid = driver.authUid || existing?.authUid || `drv-${Date.now()}`;
    const isCloudActive = cloudRepository.isEnabled() && currentUser?.provider !== 'demo';
    const nowIso = new Date().toISOString();

    if (isCloudActive) {
      try {
        if (!existing || (password && password.trim().length >= 6)) {
          const provisioned = await cloudRepository.provisionStaffAccount(
            emailLower,
            password ?? '',
            validated.fullName
          );
          authUid = provisioned.uid;
        }
        const savedDoc: DriverProfile = {
          ...driver,
          id: emailLower,
          authUid,
          email: emailLower,
          role: 'driver',
          fullName: validated.fullName,
          nrc: validated.nrc,
          licenseNumber: validated.licenseNumber,
          licenseExpiryDate: validated.licenseExpiryDate,
          phone: validated.phone,
          viberNumber: validated.viberNumber,
          address: validated.address,
          emergencyContacts: validated.emergencyContacts,
          updatedAt: nowIso,
        };
        await cloudRepository.saveDriver(savedDoc);
      } catch (err) {
        const mapped = mapStaffProvisionError(err, lang);
        const raw = err instanceof Error ? err.message : String(err);
        if (raw.toLowerCase().includes('permission')) {
          setCloudSyncError(mapped);
        }
        return { ok: false, error: mapped };
      }
    } else {
      appRepository.saveLocalUser(
        {
          uid: authUid,
          email: emailLower,
          displayName: validated.fullName,
          photoUrl: driver.photoDataUrl || driver.photoUrl || DEFAULT_USER_AVATAR_URL,
          role: 'driver',
          provider: 'demo',
          createdAt: existing?.createdAt ?? driver.createdAt ?? nowIso,
          updatedAt: nowIso,
        },
        password?.trim() || undefined
      );
    }

    const savedDriver: DriverProfile = {
      ...driver,
      id: emailLower,
      authUid,
      email: emailLower,
      role: 'driver',
      fullName: validated.fullName,
      nrc: validated.nrc,
      licenseNumber: validated.licenseNumber,
      licenseExpiryDate: validated.licenseExpiryDate,
      phone: validated.phone,
      viberNumber: validated.viberNumber,
      address: validated.address,
      emergencyContacts: validated.emergencyContacts,
      updatedAt: nowIso,
    };

    setDrivers((prev) => [
      savedDriver,
      ...prev.filter((d) => d.email.toLowerCase() !== emailLower),
    ]);

    // Sync linked vehicle metadata if any vehicle references this driver account
    const linkedVehiclesToSave: Vehicle[] = [];
    setDb((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) => {
        if (
          v.driverSource === 'account' &&
          (v.assignedDriverEmail?.toLowerCase() === emailLower || v.assignedDriverId === authUid)
        ) {
          const updatedVehicle: Vehicle = {
            ...v,
            assignedDriverId: authUid,
            assignedDriverEmail: emailLower,
            assignedDriverName: savedDriver.fullName,
            driverName: savedDriver.fullName,
            driverPhone: savedDriver.phone,
            driverViber: savedDriver.viberNumber,
          };
          linkedVehiclesToSave.push(updatedVehicle);
          return updatedVehicle;
        }
        return v;
      }),
    }));
    if (isCloudActive && linkedVehiclesToSave.length > 0) {
      await Promise.all(
        linkedVehiclesToSave.map((v) => cloudRepository.saveVehicle(v).catch(() => {}))
      );
    }

    return { ok: true };
  };

  const handleDeleteDriver = async (email: string): Promise<AdminMutationResult> => {
    const emailLower = email.trim().toLowerCase();
    const isCloudActive = cloudRepository.isEnabled() && currentUser?.provider !== 'demo';

    if (isCloudActive) {
      try {
        await cloudRepository.deleteDriver(emailLower);
      } catch (err) {
        const msg = formatSyncErr(err, 'Failed to remove driver account.');
        if (msg.toLowerCase().includes('permission')) {
          setCloudSyncError(msg);
        }
        return {
          ok: false,
          error: msg,
        };
      }
    }

    setDrivers((prev) => prev.filter((d) => d.email.toLowerCase() !== emailLower));

    const unlinkedVehicles: Vehicle[] = [];
    setDb((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) => {
        if (
          v.driverSource === 'account' &&
          v.assignedDriverEmail?.toLowerCase() === emailLower
        ) {
          const updatedVehicle: Vehicle = {
            ...v,
            driverSource: 'custom',
            assignedDriverId: undefined,
            assignedDriverEmail: undefined,
            assignedDriverName: undefined,
          };
          unlinkedVehicles.push(updatedVehicle);
          return updatedVehicle;
        }
        return v;
      }),
    }));
    if (isCloudActive && unlinkedVehicles.length > 0) {
      await Promise.all(
        unlinkedVehicles.map((v) => cloudRepository.saveVehicle(v).catch(() => {}))
      );
    }
    return { ok: true };
  };

  const handleRecordCashSettlement = async (
    settlement: DriverCashSettlement
  ): Promise<AdminMutationResult> => {
    const isCloudActive = cloudRepository.isEnabled() && currentUser?.provider !== 'demo';
    if (isCloudActive) {
      try {
        await cloudRepository.saveDriverSettlement(settlement);
      } catch (err) {
        const msg = formatSyncErr(err, 'Could not record cash clearance.');
        if (msg.toLowerCase().includes('permission')) {
          setCloudSyncError(msg);
        }
        return { ok: false, error: msg };
      }
    }
    setDriverSettlements((prev) => [
      settlement,
      ...prev.filter((item) => item.id !== settlement.id),
    ]);
    return { ok: true };
  };

  const handleDeleteCashSettlement = async (
    id: string
  ): Promise<AdminMutationResult> => {
    const isCloudActive = cloudRepository.isEnabled() && currentUser?.provider !== 'demo';
    if (isCloudActive) {
      try {
        await cloudRepository.deleteDriverSettlement(id);
      } catch (err) {
        const msg = formatSyncErr(err, 'Could not delete cash clearance.');
        if (msg.toLowerCase().includes('permission')) {
          setCloudSyncError(msg);
        }
        return { ok: false, error: msg };
      }
    }
    setDriverSettlements((prev) => prev.filter((item) => item.id !== id));
    return { ok: true };
  };

  const handleApproveDispatchBooking = async (
    booking: Booking,
    chosenDriver: DriverProfile | null
  ): Promise<AdminMutationResult> => {
    const offlineErr = requireOnlineForCloud();
    if (offlineErr) return offlineErr;

    const veh = db.vehicles.find((v) => v.id === booking.vehicleId);
    const snap = chosenDriver
      ? {
          assignedDriverId: chosenDriver.authUid || chosenDriver.id,
          assignedDriverEmail: chosenDriver.email.trim().toLowerCase(),
          assignedDriverName: chosenDriver.fullName,
          assignedDriverPhone: chosenDriver.phone,
          assignedDriverViber: chosenDriver.viberNumber,
        }
      : resolveAssignedDriverSnapshot(veh, drivers);

    const hasDriver = !!(snap.assignedDriverId || snap.assignedDriverEmail);
    const nowIso = new Date().toISOString();
    const preserveActiveDs =
      booking.dispatchStatus === 'en_route_pickup' ||
      booking.dispatchStatus === 'picked_up' ||
      booking.dispatchStatus === 'completed';

    const nextDispatchStatus: DispatchStatus = hasDriver
      ? preserveActiveDs && booking.dispatchStatus
        ? booking.dispatchStatus
        : 'assigned'
      : 'unassigned';

    const nextBookingStatus: BookingStatus =
      booking.status === 'Pending' ? 'Confirmed' : booking.status;

    const patch = {
      status: nextBookingStatus,
      dispatchStatus: nextDispatchStatus,
      assignedDriverId: snap.assignedDriverId,
      assignedDriverEmail: snap.assignedDriverEmail,
      assignedDriverName: snap.assignedDriverName,
      assignedDriverPhone: snap.assignedDriverPhone,
      assignedDriverViber: snap.assignedDriverViber,
      approvedAt: booking.approvedAt ?? nowIso,
      assignedAt: hasDriver ? booking.assignedAt ?? nowIso : booking.assignedAt,
    };

    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      try {
        await cloudRepository.updateBookingDispatchFields(booking, patch);
        setCloudSyncError(null);
      } catch (err) {
        const msg = formatSyncErr(err, 'Could not approve & dispatch booking.');
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    const updatedBooking: Booking = { ...booking, ...patch };
    setDb((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => (b.id === booking.id ? updatedBooking : b)),
    }));

    const toNotify: AppNotification[] = [];
    if (
      booking.status === 'Pending' &&
      booking.userId &&
      booking.userId !== 'counter-walkin'
    ) {
      toNotify.push(
        buildUserBookingNotification(
          updatedBooking,
          'booking_confirmed',
          veh,
          currentUser?.uid,
          nowIso
        )
      );
    }

    if (hasDriver) {
      toNotify.push(
        buildDriverDispatchNotification(updatedBooking, {
          targetDriverId: snap.assignedDriverId,
          targetDriverEmail: snap.assignedDriverEmail,
          vehicle: veh,
          actorUid: currentUser?.uid,
          nowIso,
        })
      );
    }

    await pushNotifications(toNotify);
    return { ok: true };
  };

  const handleDriverDispatchTransition = async (
    booking: Booking,
    nextDispatchStatus: Extract<DispatchStatus, 'en_route_pickup' | 'picked_up' | 'completed'>
  ): Promise<AdminMutationResult> => {
    const offlineErr = requireOnlineForCloud();
    if (offlineErr) return offlineErr;

    const nowIso = new Date().toISOString();
    const res = applyDispatchTransition(booking, nextDispatchStatus, nowIso);
    if (!res.ok) {
      return { ok: false, error: res.reason };
    }
    const updated = res.booking;
    const isCompletingCharter =
      booking.type === 'charter' &&
      nextDispatchStatus === 'completed' &&
      booking.status !== 'Completed';

    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      try {
        await cloudRepository.updateBookingDispatchFields(booking, {
          status: updated.status,
          dispatchStatus: updated.dispatchStatus,
          acceptedAt: updated.acceptedAt,
          pickedUpAt: updated.pickedUpAt,
          completedAt: updated.completedAt,
        });
        setCloudSyncError(null);
      } catch (err) {
        return {
          ok: false,
          error: formatSyncErr(err, 'Could not sync dispatch status update.'),
        };
      }
    }

    setDb((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => (b.id === booking.id ? updated : b)),
      vehicles: isCompletingCharter
        ? prev.vehicles.map((v) =>
            v.id === booking.vehicleId
              ? {
                  ...v,
                  activeSlots: (v.activeSlots ?? []).filter(
                    (s) => s.bookingId !== booking.id
                  ),
                }
              : v
          )
        : prev.vehicles,
    }));

    setDriverLocations((prev) =>
      prev.map((loc) =>
        loc.bookingId === booking.id || loc.driverId === currentUser?.uid
          ? { ...loc, dispatchStatus: nextDispatchStatus }
          : loc
      )
    );

    const notifKind = mapDispatchStatusToNotificationKind(nextDispatchStatus);
    if (notifKind) {
      const veh = db.vehicles.find((v) => v.id === booking.vehicleId);
      const toNotify: AppNotification[] = [
        buildAdminDriverLifecycleNotification(
          updated,
          notifKind,
          veh,
          currentUser?.uid,
          nowIso
        ),
      ];
      if (updated.userId && updated.userId !== 'counter-walkin') {
        toNotify.push(
          buildUserBookingNotification(
            updated,
            notifKind,
            veh,
            currentUser?.uid,
            nowIso
          )
        );
      }
      await pushNotifications(toNotify);
    }

    return { ok: true };
  };

  const handlePublishDriverLocation = async (loc: DriverLiveLocation): Promise<void> => {
    setDriverLocations((prev) => [
      loc,
      ...prev.filter((item) => item.driverId !== loc.driverId),
    ]);
    if (cloudRepository.isEnabled() && currentUser?.provider !== 'demo') {
      await cloudRepository.publishDriverLocation(loc);
    }
  };

  const handleAddExpense = (entry: ExpenseEntry) => {
    setExpenses((prev) => [entry, ...prev]);
  };

  const handleDeleteExpense = (id: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
  };

  const handleResetDemo = async (): Promise<AdminMutationResult & { note?: string }> => {
    const seed = buildSeedDatabase();
    const isCloudActive = cloudRepository.isEnabled() && currentUser?.provider !== 'demo';
    const isPrimaryOwner =
      (currentUser?.email ?? '').trim().toLowerCase() === PRIMARY_OWNER_EMAIL;

    if (isCloudActive) {
      try {
        const res = await cloudRepository.resetCloudDemoData(seed, isPrimaryOwner);
        const nextDb = res.bookingsSkippedForNonOwner
          ? { ...res.cleanSeed, bookings: db.bookings }
          : res.cleanSeed;
        cloudVehiclesSyncedRef.current = true;
        cloudTripsSyncedRef.current = true;
        setIsCloudCatalogEmpty(false);
        setCloudSyncError(null);
        setExplicitNotifications([]);
        setNotifReadIds([]);
        setNotifDismissedIds([]);
        setDriverLocations([]);
        setDriverSettlements([]);
        setExpenses([]);
        appRepository.saveExpenses([]);
        appRepository.saveNotifications([]);
        appRepository.saveNotificationReadIds([]);
        appRepository.saveNotificationDismissedIds([]);
        appRepository.saveDriverLocations([]);
        appRepository.saveDriverSettlements([]);
        appRepository.saveDatabase(nextDb);
        setDb(nextDb);
        setSelectedTripId(null);
        setTicketModalState(null);
        setCatalogSyncNonce((n) => n + 1);
        setCloudSyncNonce((n) => n + 1);
        return {
          ok: true,
          note: res.bookingsSkippedForNonOwner
            ? lang === 'my'
              ? 'ကား၊ ခရီးစဉ်နှင့် အကြောင်းကြားချက်များကို ပြန်လည်စတင်ပြီးပါပြီ (ဘိုကင်များကို ဖျက်ရန် Primary Owner အကောင့် လိုအပ်ပါသည်)။'
              : 'Fleet, trips, and notifications reset cleanly. Deleting existing bookings requires the Primary Owner account.'
            : lang === 'my'
              ? `Cloud ဒေတာအားလုံး ပြန်လည်စတင်ပြီးပါပြီ (${res.carsReset} ကား · ${res.tripsReset} ခရီးစဉ် · ${res.bookingsDeleted} ဘိုကင် ဖျက်ပြီး)။`
              : `Cloud data reset and ready to start fresh (${res.carsReset} cars, ${res.tripsReset} trips, ${res.bookingsDeleted} bookings cleared).`,
        };
      } catch (err) {
        const msg = formatSyncErr(err, 'Failed to reset cloud data.');
        setCloudSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    const freshLocal = appRepository.resetDemoData();
    setDb(freshLocal);
    setExplicitNotifications([]);
    setNotifReadIds([]);
    setNotifDismissedIds([]);
    setDriverLocations([]);
    setDriverSettlements([]);
    setExpenses([]);
    setSelectedTripId(null);
    setTicketModalState(null);
    return {
      ok: true,
      note:
        lang === 'my'
          ? 'Demo ဒေတာအားလုံးကို မူလနမူနာအသစ်ဖြင့် ပြန်လည်စတင်ပြီးပါပြီ။'
          : 'Demo data has been reset to a fresh sample dataset.',
    };
  };

  const handleSelectNav = (tab: AppTab) => {
    setAdminOpen(false);
    setActiveTab(tab);
  };

  const activeUserOrdersCount = useMemo(() => {
    if (!currentUser) return 0;
    const emailLower = currentUser.email.toLowerCase();
    return db.bookings.filter(
      (b) =>
        (b.userId === currentUser.uid ||
          (b.userEmail && b.userEmail.toLowerCase() === emailLower)) &&
        (b.status === 'Pending' || b.status === 'Confirmed' || b.status === 'Picked Up')
    ).length;
  }, [db.bookings, currentUser]);

  const userNotifications = useMemo(
    () =>
      mergeUserNotifications({
        explicitNotifications,
        bookings: db.bookings,
        vehicles: db.vehicles,
        currentUser,
        readIds: notifReadIds,
        dismissedIds: notifDismissedIds,
      }),
    [
      explicitNotifications,
      db.bookings,
      db.vehicles,
      currentUser,
      notifReadIds,
      notifDismissedIds,
    ]
  );

  const adminNotifications = useMemo(
    () =>
      mergeAdminNotifications({
        explicitNotifications,
        bookings: db.bookings,
        vehicles: db.vehicles,
        readIds: notifReadIds,
        dismissedIds: notifDismissedIds,
      }),
    [explicitNotifications, db.bookings, db.vehicles, notifReadIds, notifDismissedIds]
  );

  const driverAssignedBookings = useMemo(() => {
    if (!isDriverUser || !currentUser) return [];
    const scopeProfile =
      currentDriverProfile ??
      ({
        id: currentUser.email.toLowerCase(),
        authUid: currentUser.uid,
        email: currentUser.email.toLowerCase(),
        assignedVehicleId: undefined,
      } as Pick<DriverProfile, 'id' | 'authUid' | 'email' | 'assignedVehicleId'>);
    return db.bookings.filter(
      (b) =>
        b.status !== 'Cancelled' &&
        b.status !== 'Pending' &&
        isBookingAssignedToDriver(b, scopeProfile, db.vehicles)
    );
  }, [isDriverUser, currentUser, currentDriverProfile, db.bookings, db.vehicles]);

  const driverNotifications = useMemo(() => {
    if (!isDriverUser || !currentUser) return [];
    return mergeDriverNotifications({
      explicitNotifications,
      assignedBookings: driverAssignedBookings,
      vehicles: db.vehicles,
      currentUser,
      readIds: notifReadIds,
      dismissedIds: notifDismissedIds,
    });
  }, [
    isDriverUser,
    currentUser,
    explicitNotifications,
    driverAssignedBookings,
    db.vehicles,
    notifReadIds,
    notifDismissedIds,
  ]);

  // Browser Notification dispatcher for newly arriving unread Admin & Customer alerts
  useEffect(() => {
    if (!currentUser || appShellMode === 'driver') return;
    const isAdminConsoleOpen = isAdminUser && appShellMode === 'admin';
    const activeFeed = isAdminConsoleOpen
      ? adminNotifications
      : isAdminUser
        ? [
            ...userNotifications,
            ...adminNotifications.filter((n) => n.actorUid !== currentUser.uid),
          ]
        : userNotifications;
    const scopeKey = `${currentUser.uid}:${isAdminConsoleOpen ? 'admin' : 'user'}`;

    if (browserNotifBaselineKeyRef.current !== scopeKey) {
      browserNotifBaselineKeyRef.current = scopeKey;
      seenBrowserNotifIdsRef.current.clear();
      for (const n of activeFeed) {
        seenBrowserNotifIdsRef.current.add(n.id);
      }
      return;
    }

    for (const n of activeFeed) {
      if (!n.read) {
        dispatchBrowserNotification(n, lang, seenBrowserNotifIdsRef.current);
      }
    }
  }, [currentUser?.uid, appShellMode, isAdminUser, adminNotifications, userNotifications, lang]);

  const currentDriverLiveLocation = useMemo(() => {
    if (!currentUser) return null;
    const emailLower = currentUser.email.toLowerCase();
    return (
      driverLocations.find(
        (loc) =>
          loc.driverId === currentUser.uid ||
          loc.driverEmail.toLowerCase() === emailLower
      ) ?? null
    );
  }, [currentUser, driverLocations]);

  const navItems: { id: AppTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'book', label: t.nav.book, icon: <CarSeatIcon className="h-5 w-5" /> },
    { id: 'charter', label: t.nav.charter, icon: <KeyRound className="h-5 w-5" /> },
    {
      id: 'orders',
      label: t.nav.orders,
      icon: <ClipboardList className="h-5 w-5" />,
      badge: activeUserOrdersCount,
    },
    { id: 'profile', label: t.nav.profile, icon: <UserRound className="h-5 w-5" /> },
  ];

  // Keep modal booking synchronized with live db.bookings (e.g. if admin confirms payment while open)
  const activeTicketBooking = useMemo(() => {
    if (!ticketModalState) return null;
    return (
      db.bookings.find((b) => b.id === ticketModalState.booking.id) ??
      ticketModalState.booking
    );
  }, [ticketModalState, db.bookings]);

  const ticketVehicle = activeTicketBooking
    ? db.vehicles.find((v) => v.id === activeTicketBooking.vehicleId)
    : undefined;

  const userInitials = currentUser
    ? (currentUser.displayName || currentUser.email || 'E').slice(0, 2).toUpperCase()
    : '';

  // Strictly isolated Driver Portal shell (zero access to Admin Console or Customer booking UI)
  if (appShellMode === 'driver' && currentUser) {
    return (
      <>
        <OfflineBar isOnline={isOnline} t={t} />
        <AppUpdateBar
          visible={updateAvailable && isOnline}
          isUpdating={isUpdatingApp}
          lang={lang}
          onUpdate={() => void applyAppUpdate()}
        />
        <Suspense fallback={<ViewFallback />}>
          <DriverDashboardView
            currentUser={currentUser}
            driverProfile={currentDriverProfile}
            vehicles={db.vehicles}
            bookings={driverAssignedBookings}
            settlements={driverSettlements}
            notifications={driverNotifications}
            liveLocation={currentDriverLiveLocation}
            lang={lang}
            t={t}
            theme={theme}
            onToggleTheme={setTheme}
            onToggleLang={() => setLang((prev) => (prev === 'my' ? 'en' : 'my'))}
            onSignOut={handleSignOut}
            onTransitionDispatch={handleDriverDispatchTransition}
            onPublishLocation={handlePublishDriverLocation}
            onMarkNotificationRead={handleMarkNotificationRead}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          />
        </Suspense>
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F6FA] text-[#1E2538] dark:bg-[#0B101B] dark:text-slate-100 transition-colors duration-200">
      <OfflineBar isOnline={isOnline} t={t} />
      <AppUpdateBar
        visible={updateAvailable && isOnline}
        isUpdating={isUpdatingApp}
        lang={lang}
        onUpdate={() => void applyAppUpdate()}
      />

      {/* Floating Liquid-Glass Transparent Yellow Header */}
      <div className="sticky top-0 z-30 px-2.5 sm:px-4 pt-2.5 pointer-events-none">
        <header className="pointer-events-auto max-w-7xl mx-auto h-14 sm:h-16 rounded-2xl liquid-glass-yellow px-3.5 sm:px-5 flex items-center justify-between gap-3 sm:gap-6 transition-[background-color,box-shadow,border-color] duration-200">
          <button
            type="button"
            onClick={() => handleSelectNav('book')}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E2538] rounded-xl"
          >
            <BrandLogo size="sm" />
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#1E2538] whitespace-nowrap">
              Ever New EV
            </span>
          </button>

          {/* Desktop Nav */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 bg-white/35 dark:bg-white/20 border border-white/50 dark:border-white/25 p-1 rounded-2xl text-sm font-bold"
          >
            {navItems.map((item) => {
              const active = !adminOpen && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  className={`relative inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer interactive-press ${
                    active || (adminOpen && item.id === 'profile')
                      ? 'bg-[#1E2538] text-[#FFCE00] shadow-xs'
                      : 'text-[#111827] hover:bg-white/45'
                  }`}
                >
                  <span className="inline-flex h-4 w-4 items-center justify-center [&>svg]:h-4 [&>svg]:w-4">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Top-Right Actions: Install App + Simple Avatar-Only Profile Circle */}
          <div className="flex items-center gap-2 shrink-0">
            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallAction}
                className="min-h-[36px] hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#1E2538] hover:bg-slate-800 px-3 text-xs font-extrabold text-[#FFCE00] transition-colors interactive-press whitespace-nowrap cursor-pointer shadow-xs"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{lang === 'my' ? 'Install' : 'Install App'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleSelectNav('profile')}
              aria-label={
                currentUser
                  ? `${currentUser.displayName} profile`
                  : lang === 'my'
                    ? 'အကောင့်ဝင်ရောက်ရန်'
                    : 'Sign in / Profile'
              }
              className="relative flex items-center justify-center h-9 w-9 sm:h-10 sm:w-10 aspect-square p-0 rounded-full overflow-hidden shrink-0 cursor-pointer interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E2538] ring-2 ring-white/80 shadow-sm bg-[#1E2538] text-[#FFCE00]"
            >
              {currentUser && headerAvatarFailed ? (
                <span className="flex h-full w-full items-center justify-center text-xs font-extrabold">
                  {userInitials}
                </span>
              ) : (
                <img
                  src={resolveProfileAvatarUrl(currentUser?.photoUrl)}
                  alt={currentUser ? currentUser.displayName : 'Profile'}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => {
                    if (currentUser) setHeaderAvatarFailed(true);
                  }}
                  className="block h-full w-full rounded-full object-cover object-center"
                />
              )}
            </button>
          </div>
        </header>
      </div>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-4 pb-28 md:pb-12 space-y-5">
        <PWAInlineNotice
          visible={!isInstalled && !bannerDismissed && !adminOpen && activeTab !== 'profile'}
          t={t}
          onInstallClick={handleInstallAction}
          onDismiss={() => setBannerDismissed(true)}
        />

        {isAdminUser &&
          !adminOpen &&
          ((carsSyncError || tripsSyncError || cloudSyncError) ?? '')
            .toLowerCase()
            .match(/permission|rules/) && (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-900 dark:text-red-200"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-4.5 w-4.5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    {lang === 'my'
                      ? 'Firestore Rules မတင်ရသေးပါ — Firebase Console တွင် Publish လုပ်ရန် လိုအပ်ပါသည်'
                      : 'Firestore Rules Pending — Publish firestore.rules in Firebase Console'}
                  </p>
                  <p className="text-[11px] text-red-700/90 dark:text-red-300/90 mt-0.5">
                    {carsSyncError || tripsSyncError || cloudSyncError}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAdminOpen(true)}
                className="self-start sm:self-center shrink-0 min-h-[34px] rounded-xl bg-red-600 hover:bg-red-700 text-white px-3.5 py-1.5 text-[11px] font-bold cursor-pointer interactive-press whitespace-nowrap"
              >
                {lang === 'my' ? 'Admin တွင် ပြင်ဆင်မည်' : 'Fix in Admin Console'}
              </button>
            </div>
          )}

        <Suspense fallback={<ViewFallback />}>
          {adminOpen && isAdminUser && currentUser ? (
            <div key="admin-view" className="animate-view-in">
              <AdminDashboardView
                currentUser={currentUser}
                db={db}
                admins={admins}
                drivers={drivers}
                driverLocations={driverLocations}
                driverSettlements={driverSettlements}
                expenses={expenses}
                lang={lang}
                t={t}
                cloudSyncError={carsSyncError || tripsSyncError || cloudSyncError}
                isCloudCatalogEmpty={isCloudCatalogEmpty}
                onRetryCloudSync={() => {
                  setCloudSyncError(null);
                  setCarsSyncError(null);
                  setTripsSyncError(null);
                  setCatalogSyncNonce((n) => n + 1);
                  setCloudSyncNonce((n) => n + 1);
                }}
                onBackToProfile={() => {
                  setAdminOpen(false);
                  setActiveTab('profile');
                }}
                onLogout={handleSignOut}
                onUpdateBookingStatus={handleUpdateBookingStatus}
                onApproveDispatchBooking={handleApproveDispatchBooking}
                onConfirmPayment={handleConfirmPayment}
                onInspectBooking={(b) => setTicketModalState({ booking: b, mode: 'detail' })}
                onAddVehicle={handleAddVehicle}
                onUpdateVehicle={handleUpdateVehicle}
                onDeleteVehicle={handleDeleteVehicle}
                onSaveDriver={handleSaveDriver}
                onDeleteDriver={handleDeleteDriver}
                onRecordCashSettlement={handleRecordCashSettlement}
                onDeleteCashSettlement={handleDeleteCashSettlement}
                onPublishTrip={handlePublishTrip}
                onUpdateTrip={handleUpdateTrip}
                onAdminSellSeats={handleAdminSellSeats}
                onAdminCreateCharter={handleAdminCreateCharter}
                onDeleteTrip={handleDeleteTrip}
                onAddExpense={handleAddExpense}
                onDeleteExpense={handleDeleteExpense}
                onAddAdmin={handleAddAdmin}
                onDeleteAdmin={handleDeleteAdmin}
                onSeedInitialData={handleSeedInitialData}
                onReplaceDatabase={setDb}
                onResetDemo={handleResetDemo}
                notifications={adminNotifications}
                onMarkNotificationRead={handleMarkNotificationRead}
                onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
                onDismissNotification={handleDismissNotification}
              />
            </div>
          ) : (
            <div key={activeTab} className="animate-view-in">
              {activeTab === 'book' && (
                <BookSeatView
                  route={seatRoute}
                  date={seatDate}
                  trips={db.trips}
                  vehicles={db.vehicles}
                  bookings={db.bookings}
                  selectedTripId={selectedTripId}
                  currentUser={currentUser}
                  isOnline={isOnline}
                  lang={lang}
                  t={t}
                  onChangeRoute={setSeatRoute}
                  onChangeDate={(nextDate) =>
                    setSeatDate(clampToMinPrebookDate(nextDate, getMinPrebookDate()))
                  }
                  onSelectTrip={setSelectedTripId}
                  onSwitchToCharter={() => setActiveTab('charter')}
                  onRequireAuth={handleRequireAuth}
                  onConfirmSeatBooking={handleConfirmSeatBooking}
                />
              )}

              {activeTab === 'charter' && (
                <CharterCarView
                  route={charterRoute}
                  date={charterDate}
                  time={charterTime}
                  vehicles={db.vehicles}
                  trips={db.trips}
                  bookings={db.bookings}
                  currentUser={currentUser}
                  isOnline={isOnline}
                  lang={lang}
                  t={t}
                  onChangeRoute={setCharterRoute}
                  onChangeDate={(nextDate) =>
                    setCharterDate(clampToMinPrebookDate(nextDate, getMinPrebookDate()))
                  }
                  onChangeTime={setCharterTime}
                  onRequireAuth={handleRequireAuth}
                  onConfirmCharterBooking={handleConfirmCharterBooking}
                />
              )}

              {activeTab === 'orders' && (
                <OrdersView
                  currentUser={currentUser}
                  bookings={db.bookings}
                  vehicles={db.vehicles}
                  driverLocations={driverLocations}
                  onSubscribeDriverLocation={(driverId, cb) =>
                    cloudRepository.isEnabled() && currentUser?.provider !== 'demo'
                      ? cloudRepository.subscribeDriverLocation(driverId, cb)
                      : () => {}
                  }
                  notifications={userNotifications}
                  lang={lang}
                  t={t}
                  onSelectBooking={(booking) =>
                    setTicketModalState({ booking, mode: 'detail' })
                  }
                  onMarkNotificationRead={handleMarkNotificationRead}
                  onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
                  onDismissNotification={handleDismissNotification}
                  onGoToSignIn={() => handleGoToAuth('signin')}
                />
              )}

              {activeTab === 'profile' && (
                <ProfileView
                  currentUser={currentUser}
                  isAdminUser={isAdminUser}
                  bookings={db.bookings}
                  lang={lang}
                  t={t}
                  theme={theme}
                  initialAuthMode={profileAuthMode}
                  authPromptMessage={authPromptMessage}
                  onToggleTheme={setTheme}
                  onToggleLang={() => setLang((prev) => (prev === 'my' ? 'en' : 'my'))}
                  onOpenIntro={() => setOnboardingOpen(true)}
                  onEmailSignIn={handleEmailSignIn}
                  onEmailRegister={handleEmailRegister}
                  onGoogleSignIn={handleGoogleSignIn}
                  onSendPasswordReset={handleSendPasswordReset}
                  onUpdateDisplayName={handleUpdateDisplayName}
                  onChangePassword={handleChangePassword}
                  onSignOut={handleSignOut}
                  onOpenAdminConsole={() => setAdminOpen(true)}
                  onOpenOrders={() => handleSelectNav('orders')}
                  appBuildId={appBuildId}
                  updateAvailable={updateAvailable}
                  isCheckingUpdate={isCheckingUpdate}
                  isUpdatingApp={isUpdatingApp}
                  updateCheckResult={updateCheckResult}
                  onCheckForUpdate={() => void checkForUpdate({ manual: true })}
                  onApplyAppUpdate={() => void applyAppUpdate()}
                />
              )}
            </div>
          )}
        </Suspense>
      </main>

      {/* Clean Minimal Desktop Footer */}
      <footer className="hidden md:block bg-white dark:bg-[#111827] border-t border-slate-200/70 dark:border-slate-800/80 text-slate-500 dark:text-slate-400 transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2.5">
            <BrandLogo size="sm" className="h-7 w-7 rounded-lg" />
            <span className="font-display font-bold text-[#1E2538] dark:text-white">Ever New EV Group</span>
            <span>· {t.brandTagline}</span>
          </div>
          <span>© 2026 Ever New EV Group, Myanmar</span>
        </div>
      </footer>

      {/* Floating Liquid-Glass Transparent Yellow Mobile Bottom Navigation Capsule (hidden inside Admin Console) */}
      {!(adminOpen && isAdminUser && currentUser) && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-3 inset-x-3 z-40 h-16 px-2 rounded-full liquid-glass-yellow grid grid-cols-4 items-center transition-[background-color,box-shadow,border-color] duration-200"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative h-12 mx-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 transition-all interactive-press cursor-pointer ${
                  active
                    ? 'bg-[#1E2538] text-[#FFCE00] shadow-sm'
                    : 'text-[#111827] hover:bg-white/25'
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  {item.icon}
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -top-1 -right-2 h-4 min-w-[16px] rounded-full bg-red-600 px-1 text-[9px] font-extrabold text-white flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                </span>
                <span className="text-[10px] font-extrabold tracking-tight whitespace-nowrap leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Modals & Notices */}
      <CookieConsentBanner
        visible={!cookieAccepted && !onboardingOpen}
        lang={lang}
        onAccept={() => {
          appRepository.acceptCookies();
          setCookieAccepted(true);
        }}
      />

      {/* Lazy-mounted Modals (zero JS parsed until opened) */}
      <Suspense fallback={null}>
        {onboardingOpen && (
          <OnboardingModal
            open={onboardingOpen}
            lang={lang}
            onFinish={() => {
              appRepository.markOnboardingSeen();
              setOnboardingOpen(false);
            }}
          />
        )}

        {authRequiredState.open && (
          <AuthRequiredModal
            open={authRequiredState.open}
            lang={lang}
            contextLabel={authRequiredState.context}
            onCreateAccount={() => handleGoToAuth('signup')}
            onSignIn={() => handleGoToAuth('signin')}
            onClose={() => setAuthRequiredState({ open: false })}
          />
        )}

        {installModalOpen && !isInstalled && (
          <PWAInstallModal
            open={installModalOpen}
            isIOS={isIOS}
            isInstallable={isInstallable}
            t={t}
            onInstall={handleInstallAction}
            onClose={() => setInstallModalOpen(false)}
          />
        )}

        {activeTicketBooking && (
          <TicketModal
            booking={activeTicketBooking}
            vehicle={ticketVehicle}
            mode={
              ticketModalState?.mode ??
              (activeTicketBooking.status === 'Pending' ? 'pending' : 'confirmed')
            }
            lang={lang}
            t={t}
            onClose={() => setTicketModalState(null)}
          />
        )}
      </Suspense>
    </div>
  );
}
