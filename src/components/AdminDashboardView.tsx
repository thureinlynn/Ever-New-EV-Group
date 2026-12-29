import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Bell,
  CalendarClock,
  CarFront,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Cloud,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileBadge2,
  FileText,
  HardDrive,
  KeyRound,
  Loader2,
  LogOut,
  Navigation,
  PhoneCall,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AdminAccount,
  AppDatabase,
  AppNotification,
  Booking,
  BookingStatus,
  BookingType,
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
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  computeDailyAnalytics,
  countPendingBookings,
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
  getSeatLayout,
  toLocalDateString,
} from '../utils/availability';
import {
  normalizeBookingDispatchStatus,
  resolveAssignedDriverSnapshot,
} from '../utils/dispatchLifecycle';
import { sendRoleTestNotification } from '../utils/notifications';
import {
  getNotificationPermissionState,
  readPermissionPromptDismissed,
  requestNotificationPermissionState,
  savePermissionPromptDismissed,
  type BrowserPermissionState,
} from '../utils/permissions';
import { AdminDriversPanel } from './AdminDriversPanel';
import { AdminErpPanel } from './AdminErpPanel';
import { AdminFleetPanel, type AdminMutationResult } from './AdminFleetPanel';
import { AdminOnBehalfBookingModal } from './AdminOnBehalfBookingModal';
import { AdminOperationsPanel } from './AdminOperationsPanel';
import { AdminSeatSalesPanel } from './AdminSeatSalesPanel';
import { AdminTripsPanel } from './AdminTripsPanel';
import { CarSeatIcon } from './CarSeatIcon';
import { ConfirmModal } from './ConfirmModal';
import { TablePagination } from './TablePagination';
import { appRepository } from '../services/repository';
import { PRIMARY_OWNER_EMAIL } from '../services/cloudRepository';
import { ADMIN_PAGE_SIZE, paginateItems } from '../utils/pagination';
import { validateStaffAccountInput } from '../utils/staffValidation';
import {
  firebaseDatabaseId,
  firebaseProjectId,
  isFirebaseConfigured,
} from '../services/firebase';
import firestoreRulesText from '../../firestore.rules?raw';

type AdminSubTab =
  | 'bookings'
  | 'operations'
  | 'seatSales'
  | 'trips'
  | 'fleet'
  | 'drivers'
  | 'erp'
  | 'admins'
  | 'data';

const BOOKING_STATUSES: BookingStatus[] = [
  'Pending',
  'Confirmed',
  'Picked Up',
  'Completed',
  'Cancelled',
];

const STATUS_STYLES: Record<BookingStatus, string> = {
  Pending:
    'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
  Confirmed:
    'bg-yellow-50 dark:bg-yellow-950/50 text-amber-900 dark:text-[#FFD302] border-yellow-300 dark:border-yellow-700/70',
  'Picked Up':
    'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/70',
  Completed:
    'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  Cancelled:
    'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/70',
};

interface AdminDashboardViewProps {
  currentUser: UserProfile;
  db: AppDatabase;
  admins: AdminAccount[];
  drivers?: DriverProfile[];
  driverLocations?: DriverLiveLocation[];
  driverSettlements?: DriverCashSettlement[];
  expenses: ExpenseEntry[];
  lang: Language;
  t: TranslationStrings;
  cloudSyncError?: string | null;
  isCloudCatalogEmpty?: boolean;
  onRetryCloudSync?: () => void;
  onBackToProfile: () => void;
  onLogout: () => void;
  onUpdateBookingStatus: (booking: Booking, status: BookingStatus) => Promise<AdminMutationResult>;
  onApproveDispatchBooking?: (
    booking: Booking,
    driver: DriverProfile | null
  ) => Promise<AdminMutationResult>;
  onConfirmPayment: (booking: Booking) => Promise<AdminMutationResult>;
  onInspectBooking?: (booking: Booking) => void;
  onAddVehicle: (vehicle: Vehicle) => Promise<AdminMutationResult>;
  onUpdateVehicle: (vehicle: Vehicle) => Promise<AdminMutationResult>;
  onDeleteVehicle: (vehicleId: string) => Promise<AdminMutationResult>;
  onSaveDriver?: (
    driver: DriverProfile,
    password?: string
  ) => Promise<AdminMutationResult>;
  onDeleteDriver?: (email: string) => Promise<AdminMutationResult>;
  onRecordCashSettlement?: (
    settlement: DriverCashSettlement
  ) => Promise<AdminMutationResult>;
  onDeleteCashSettlement?: (id: string) => Promise<AdminMutationResult>;
  onPublishTrip: (trip: Trip) => Promise<AdminMutationResult>;
  onUpdateTrip: (trip: Trip) => Promise<AdminMutationResult>;
  onAdminSellSeats: (payload: {
    trip: Trip;
    seatIds: string[];
    passengerName: string;
    passengerPhone: string;
    pickupPoint: string;
    dropoffPoint: string;
    paymentMethod: PaymentMethod;
    paymentNote: string;
    markAsPaid: boolean;
  }) => Promise<AdminMutationResult>;
  onAdminCreateCharter: (payload: {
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
  }) => Promise<AdminMutationResult>;
  onDeleteTrip: (tripId: string) => Promise<AdminMutationResult>;
  onAddExpense: (entry: ExpenseEntry) => void;
  onDeleteExpense: (id: string) => void;
  onAddAdmin: (admin: AdminAccount, password: string) => Promise<AdminMutationResult>;
  onDeleteAdmin: (email: string) => Promise<AdminMutationResult>;
  onSeedInitialData: () => Promise<AdminMutationResult>;
  onReplaceDatabase: (next: AppDatabase) => void;
  onResetDemo: () => Promise<AdminMutationResult & { note?: string }>;
  notifications?: AppNotification[];
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: (ids: string[]) => void;
  onDismissNotification?: (id: string) => void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  currentUser,
  db,
  admins,
  drivers = [],
  driverLocations = [],
  driverSettlements = [],
  expenses,
  lang,
  t,
  cloudSyncError,
  isCloudCatalogEmpty = false,
  onRetryCloudSync,
  onBackToProfile,
  onLogout,
  onUpdateBookingStatus,
  onApproveDispatchBooking,
  onConfirmPayment,
  onInspectBooking,
  onAddVehicle,
  onUpdateVehicle,
  onDeleteVehicle,
  onSaveDriver,
  onDeleteDriver,
  onRecordCashSettlement,
  onDeleteCashSettlement,
  onPublishTrip,
  onUpdateTrip,
  onAdminSellSeats,
  onAdminCreateCharter,
  onDeleteTrip,
  onAddExpense,
  onDeleteExpense,
  onAddAdmin,
  onDeleteAdmin,
  onSeedInitialData,
  onReplaceDatabase,
  onResetDemo,
  notifications = [],
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onDismissNotification,
}) => {
  const [subTab, setSubTab] = useState<AdminSubTab>('bookings');
  const [focusTripId, setFocusTripId] = useState<string | null>(null);
  const [onBehalfOpen, setOnBehalfOpen] = useState(false);
  const [dispatchBooking, setDispatchBooking] = useState<Booking | null>(null);
  const [selectedDriverEmail, setSelectedDriverEmail] = useState<string>('');
  const [dispatching, setDispatching] = useState(false);
  const [dispatchErr, setDispatchErr] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | BookingType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [bookingsPage, setBookingsPage] = useState(1);
  const [adminsPage, setAdminsPage] = useState(1);
  const [notifsPage, setNotifsPage] = useState(1);
  const [notifsExpanded, setNotifsExpanded] = useState(true);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [vehicleToDelete, setVehicleToDelete] = useState<Vehicle | null>(null);
  const [dataMessage, setDataMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [confirmingPayId, setConfirmingPayId] = useState<string | null>(null);
  const [deleteVehicleError, setDeleteVehicleError] = useState<string | null>(null);
  const [rulesCopied, setRulesCopied] = useState(false);
  const [browserNotifPerm, setBrowserNotifPerm] = useState<BrowserPermissionState>(() =>
    getNotificationPermissionState()
  );
  const [adminNotifPromptDismissed, setAdminNotifPromptDismissed] = useState<boolean>(() =>
    readPermissionPromptDismissed('evernew_admin_pwa_notif_dismissed_v1')
  );
  const [requestingAdminNotif, setRequestingAdminNotif] = useState(false);
  const [adminNotifFeedback, setAdminNotifFeedback] = useState<string | null>(null);

  useEffect(() => {
    const syncPerm = () => setBrowserNotifPerm(getNotificationPermissionState());
    syncPerm();
    window.addEventListener('focus', syncPerm);
    return () => window.removeEventListener('focus', syncPerm);
  }, []);

  const handleEnableAdminNotifs = async () => {
    if (browserNotifPerm === 'granted') {
      sendRoleTestNotification('admin', lang);
      setAdminNotifFeedback(
        lang === 'my'
          ? 'Admin Browser / PWA စမ်းသပ်အသိပေးချက် ပေးပို့ပြီးပါပြီ။'
          : 'Sent a test Admin Browser / PWA notification.'
      );
      return;
    }
    setRequestingAdminNotif(true);
    setAdminNotifFeedback(null);
    try {
      const next = await requestNotificationPermissionState();
      setBrowserNotifPerm(next);
      if (next === 'granted') {
        sendRoleTestNotification('admin', lang);
        setAdminNotifFeedback(
          lang === 'my'
            ? 'Admin Browser / PWA အသိပေးချက် ဖွင့်ပြီးပါပြီ။'
            : 'Admin Browser / PWA notifications are enabled.'
        );
      } else if (next === 'denied') {
        setAdminNotifFeedback(
          lang === 'my'
            ? 'ဘရောက်ဇာ ဆက်တင်မှ Notifications ကို ခွင့်ပြုပေးပါ။'
            : 'Browser / PWA notifications are blocked. Allow notifications in site settings.'
        );
      }
    } finally {
      setRequestingAdminNotif(false);
    }
  };

  // Admin account form state
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [showNewAdminPassword, setShowNewAdminPassword] = useState(false);
  const [newAdminRole, setNewAdminRole] = useState<'admin' | 'owner'>('admin');
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [adminMsg, setAdminMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const today = toLocalDateString(new Date());
  const isDbEmpty = db.vehicles.length === 0 && db.trips.length === 0;
  const isDemoWarning = isFirebaseConfigured && currentUser.provider === 'demo';

  const vehicleMap = useMemo(() => {
    const map = new Map<string, Vehicle>();
    for (const v of db.vehicles) map.set(v.id, v);
    return map;
  }, [db.vehicles]);

  const analytics = useMemo(() => {
    const layouts: Record<string, Vehicle['layout']> = {};
    for (const v of db.vehicles) layouts[v.id] = v.layout;
    return computeDailyAnalytics(today, db.trips, db.bookings, layouts);
  }, [today, db.vehicles, db.trips, db.bookings]);

  const totalPendingCount = useMemo(
    () => countPendingBookings(db.bookings),
    [db.bookings]
  );

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...db.bookings]
      .filter((b) => {
        if (typeFilter !== 'all' && b.type !== typeFilter) return false;
        if (statusFilter !== 'all' && b.status !== statusFilter) return false;
        if (!q) return true;
        const veh = vehicleMap.get(b.vehicleId);
        return (
          b.referenceCode.toLowerCase().includes(q) ||
          b.passengerName.toLowerCase().includes(q) ||
          b.passengerPhone.toLowerCase().includes(q) ||
          (veh?.model.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [db.bookings, searchQuery, typeFilter, statusFilter, vehicleMap]);

  const bookingsPagination = useMemo(
    () => paginateItems(filteredBookings, bookingsPage, ADMIN_PAGE_SIZE),
    [filteredBookings, bookingsPage]
  );

  const adminsPagination = useMemo(
    () => paginateItems(admins, adminsPage, ADMIN_PAGE_SIZE),
    [admins, adminsPage]
  );

  const notifsPagination = useMemo(
    () => paginateItems(notifications, notifsPage, ADMIN_PAGE_SIZE),
    [notifications, notifsPage]
  );

  const unreadAdminNotifIds = useMemo(
    () => notifications.filter((n) => !n.read).map((n) => n.id),
    [notifications]
  );

  const handleSeedClick = async () => {
    setSeeding(true);
    setDataMessage(null);
    try {
      const res = await onSeedInitialData();
      setDataMessage(
        res.ok
          ? {
              kind: 'ok',
              text:
                lang === 'my'
                  ? 'မူလ EV ကားနှင့် ခရီးစဉ်များကို Cloud Firestore သို့ ထည့်သွင်းပြီးပါပြီ။'
                  : 'Initial EV cars, trips, and owner admin synced to Firestore.',
            }
          : { kind: 'err', text: res.error ?? 'Seed failed.' }
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetOpen(false);
    setResetting(true);
    setDataMessage(null);
    try {
      const res = await onResetDemo();
      if (res.ok) {
        setSearchQuery('');
        setTypeFilter('all');
        setStatusFilter('all');
        setBookingsPage(1);
        setAdminsPage(1);
        setNotifsPage(1);
        setFocusTripId(null);
        setDataMessage({
          kind: 'ok',
          text:
            res.note ??
            (lang === 'my'
              ? 'Demo ဒေတာကို ပြန်လည်စတင်ပြီးပါပြီ။'
              : 'Demo data has been reset successfully.'),
        });
      } else {
        setDataMessage({
          kind: 'err',
          text: res.error ?? (lang === 'my' ? 'ပြန်လည်စတင်မရပါ။' : 'Reset failed.'),
        });
      }
    } finally {
      setResetting(false);
    }
  };

  const handleConfirmPaymentClick = async (booking: Booking) => {
    setConfirmingPayId(booking.id);
    try {
      await onConfirmPayment(booking);
    } finally {
      setConfirmingPayId(null);
    }
  };

  const handleConfirmDeleteVehicle = async () => {
    if (!vehicleToDelete) return;
    const target = vehicleToDelete;
    setVehicleToDelete(null);
    setDeleteVehicleError(null);
    const res = await onDeleteVehicle(target.id);
    if (!res.ok) {
      setDeleteVehicleError(res.error ?? 'Could not delete vehicle.');
    }
  };

  const handleAddAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminMsg(null);

    const validated = validateStaffAccountInput({
      email: newAdminEmail,
      displayName: newAdminName,
      password: newAdminPassword,
    });
    if (!validated.ok) {
      setAdminMsg({
        kind: 'err',
        text: lang === 'my' ? validated.errorMy : validated.errorEn,
      });
      return;
    }

    setAddingAdmin(true);
    try {
      const res = await onAddAdmin(
        {
          email: validated.email,
          displayName: validated.displayName,
          role: newAdminRole,
          active: true,
          addedBy: currentUser.email,
          createdAt: new Date().toISOString(),
        },
        validated.password
      );

      if (res.ok) {
        const addedRole = newAdminRole;
        setNewAdminEmail('');
        setNewAdminName('');
        setNewAdminPassword('');
        setShowNewAdminPassword(false);
        setNewAdminRole('admin');
        setAdminMsg({
          kind: 'ok',
          text:
            lang === 'my'
              ? `${validated.email} ကို စကားဝှက်ဖြင့် ${addedRole === 'owner' ? 'Owner' : 'Staff Admin'} အကောင့် ဖန်တီးပြီးပါပြီ။ Profile မှ Email + Password ဖြင့် ဝင်ရောက်နိုင်ပါသည်။`
              : `${validated.email} created as ${addedRole}. They can now sign in with this email and password.`,
        });
      } else {
        setAdminMsg({ kind: 'err', text: res.error ?? 'Could not add staff account.' });
      }
    } finally {
      setAddingAdmin(false);
    }
  };

  const handleExport = () => {
    const json = appRepository.exportJson(db);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ever-new-ev-backup-${today}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setDataMessage({
      kind: 'ok',
      text: lang === 'my' ? 'JSON Backup ဖိုင်ကို ဒေါင်းလုဒ်ဆွဲပြီးပါပြီ။' : 'JSON backup downloaded.',
    });
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = appRepository.importJson(text);
      if (result.ok) {
        onReplaceDatabase(result.data);
        setDataMessage({ kind: 'ok', text: t.admin.importSuccess });
      } else {
        setDataMessage({ kind: 'err', text: result.error });
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  const renderSeatLabel = (b: Booking) => {
    if (b.type === 'charter') return t.admin.filterCharter;
    const veh = vehicleMap.get(b.vehicleId);
    const layout = veh ? getSeatLayout(veh.layout) : [];
    return b.seatIds.map((id) => layout.find((s) => s.id === id)?.code ?? id).join(', ');
  };

  const handleCopyRules = async () => {
    try {
      await navigator.clipboard.writeText(firestoreRulesText);
      setRulesCopied(true);
      setTimeout(() => setRulesCopied(false), 2200);
    } catch {
      // Ignore clipboard failures gracefully
    }
  };

  const openDispatchModal = (booking: Booking) => {
    const veh = vehicleMap.get(booking.vehicleId);
    const snap = resolveAssignedDriverSnapshot(veh, drivers);
    setSelectedDriverEmail(
      (booking.assignedDriverEmail || snap.assignedDriverEmail || '').toLowerCase()
    );
    setDispatchErr('');
    setDispatching(false);
    setDispatchBooking(booking);
  };

  const handleDispatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchBooking || !onApproveDispatchBooking) return;
    setDispatchErr('');
    const chosenDriver =
      drivers.find(
        (d) => d.email.trim().toLowerCase() === selectedDriverEmail.trim().toLowerCase()
      ) ?? null;

    setDispatching(true);
    try {
      const res = await onApproveDispatchBooking(dispatchBooking, chosenDriver);
      if (!res.ok) {
        setDispatchErr(res.error ?? 'Could not confirm dispatch.');
        return;
      }
      setDispatchBooking(null);
    } finally {
      setDispatching(false);
    }
  };

  const activeOpsCount = useMemo(
    () =>
      db.bookings.filter((b) => {
        if (b.status === 'Cancelled' || b.status === 'Completed') return false;
        const ds = normalizeBookingDispatchStatus(b);
        return ds !== 'completed';
      }).length,
    [db.bookings]
  );

  const adminNavItems: {
    key: AdminSubTab;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      key: 'bookings',
      label: t.admin.tabBookings,
      shortLabel: lang === 'my' ? 'ဘိုကင်' : 'Orders',
      icon: <ClipboardList className="h-4.5 w-4.5" />,
      badge: totalPendingCount > 0 ? totalPendingCount : undefined,
    },
    {
      key: 'operations',
      label: lang === 'my' ? 'Operations Live' : 'Operations Live',
      shortLabel: lang === 'my' ? 'Live Ops' : 'Ops Live',
      icon: <Navigation className="h-4.5 w-4.5" />,
      badge: activeOpsCount > 0 ? activeOpsCount : undefined,
    },
    {
      key: 'seatSales',
      label: t.admin.tabSeatSales,
      shortLabel: lang === 'my' ? 'ထိုင်ခုံ' : 'Seats',
      icon: <CarSeatIcon className="h-4.5 w-4.5" />,
    },
    {
      key: 'trips',
      label: t.admin.tabTrips,
      shortLabel: lang === 'my' ? 'ခရီးစဉ်' : 'Trips',
      icon: <CalendarClock className="h-4.5 w-4.5" />,
    },
    {
      key: 'fleet',
      label: t.admin.tabFleet,
      shortLabel: lang === 'my' ? 'ကား' : 'Fleet',
      icon: <CarFront className="h-4.5 w-4.5" />,
    },
    {
      key: 'drivers',
      label: lang === 'my' ? 'ယာဉ်မောင်း' : 'Drivers',
      shortLabel: lang === 'my' ? 'မောင်းသူ' : 'Drivers',
      icon: <FileBadge2 className="h-4.5 w-4.5" />,
    },
    {
      key: 'erp',
      label: t.admin.tabErp,
      shortLabel: 'ERP',
      icon: <Wallet className="h-4.5 w-4.5" />,
    },
    {
      key: 'admins',
      label: t.admin.tabAdmins,
      shortLabel: lang === 'my' ? 'Admin' : 'Staff',
      icon: <Users className="h-4.5 w-4.5" />,
    },
    {
      key: 'data',
      label: t.admin.tabData,
      shortLabel: lang === 'my' ? 'ဒေတာ' : 'Data',
      icon: <Database className="h-4.5 w-4.5" />,
    },
  ];

  const isRulesError =
    (cloudSyncError ?? '').toLowerCase().includes('permission') ||
    (cloudSyncError ?? '').toLowerCase().includes('rules');

  const firebaseRulesConsoleUrl = firebaseProjectId
    ? `https://console.firebase.google.com/project/${encodeURIComponent(firebaseProjectId)}/firestore/databases/${encodeURIComponent(
        firebaseDatabaseId === '(default)' ? '-default-' : firebaseDatabaseId
      )}/rules`
    : 'https://console.firebase.google.com/';

  return (
    <div className="space-y-5 pb-6 md:pb-0">
      {/* Header Bar */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.08)] overflow-hidden">
        <div className="h-2 w-full bg-[#FFCE00]" />
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={onBackToProfile}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E2538] dark:text-[#FFCE00] hover:opacity-80 cursor-pointer mb-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {lang === 'my' ? 'အကောင့်စာမျက်နှာသို့ ပြန်သွားမည်' : 'Back to Profile'}
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#1E2538] dark:text-white">
                {t.admin.dashboardTitle}
              </h1>
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#FFF6CC] dark:bg-yellow-950/50 px-2.5 py-0.5 text-[11px] font-extrabold text-[#1E2538] dark:text-[#FFCE00]">
                {isFirebaseConfigured && currentUser.provider !== 'demo' ? (
                  <>
                    <Cloud className="h-3 w-3" />
                    Live Cloud Sync
                  </>
                ) : (
                  <>
                    <HardDrive className="h-3 w-3" />
                    Local Session
                  </>
                )}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {currentUser.displayName} · {currentUser.email}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            <button
              type="button"
              data-testid="admin-onbehalf-btn"
              onClick={() => setOnBehalfOpen(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-4 py-2 text-xs font-extrabold text-[#1E2538] shadow-xs cursor-pointer whitespace-nowrap interactive-press"
            >
              <PhoneCall className="h-4 w-4" />
              {lang === 'my' ? 'ဖောက်သည်ကိုယ်စား ဘိုကင်' : 'Book for Customer'}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1E2538] hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border dark:border-slate-700 px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap interactive-press"
            >
              <LogOut className="h-4 w-4 text-[#FFCE00]" />
              {t.admin.logoutBtn}
            </button>
          </div>
        </div>
      </div>

      {/* Warning when signed in as Local Demo while Firebase Cloud is active */}
      {isDemoWarning && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/80 p-4 flex items-start gap-3 text-xs text-amber-950 dark:text-amber-200"
        >
          <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-[#FFCE00] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">
              {lang === 'my'
                ? 'Local Demo အကောင့်ဖြင့် ဝင်ရောက်ထားသောကြောင့် အခြားစက်များသို့ Sync မဖြစ်နိုင်ပါ'
                : 'Signed in as Local Demo — changes will NOT sync to other devices'}
            </p>
            <p className="leading-relaxed">
              {lang === 'my'
                ? 'ကားစာရင်းနှင့် ဓာတ်ပုံများကို စက်အားလုံးသို့ Sync ဖြစ်စေရန် Firebase Authentication ထဲရှိ တကယ့် Admin Email (evernewev.app@gmail.com) သို့မဟုတ် Google Account ဖြင့် ဝင်ရောက်ပါ။'
                : 'Sign out and log in with your real Firebase account (evernewev.app@gmail.com or Google Sign-In) so fleet changes save to Firestore across all devices.'}
            </p>
          </div>
        </div>
      )}

      {/* Surface Firestore Sync or Rules Error Clearly with 1-Click Rules Copy + Console Link */}
      {(cloudSyncError || deleteVehicleError) && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/80 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs text-red-800 dark:text-red-200"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">
                {lang === 'my' ? 'Cloud Sync အမှားအယွင်း' : 'Cloud Sync Issue'}
                {firebaseProjectId ? ` · ${firebaseProjectId} (${firebaseDatabaseId})` : ''}
              </p>
              <p className="leading-relaxed">{deleteVehicleError ?? cloudSyncError}</p>
              {isRulesError && (
                <p className="text-[11px] text-red-700/90 dark:text-red-300/90 leading-relaxed">
                  {lang === 'my'
                    ? 'Firebase Console → Firestore Database → Rules သို့ သွား၍ firestore.rules ကို Paste လုပ်ပြီး Publish နှိပ်ပါ။ ထို့နောက် Retry Sync ကို နှိပ်ပါ။'
                    : 'Fix: Copy rules → open Firebase Console Rules → Paste & Publish, then click Retry Sync.'}
                </p>
              )}
            </div>
          </div>

          {isRulesError && (
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyRules()}
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer interactive-press whitespace-nowrap"
              >
                {rulesCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {rulesCopied
                  ? lang === 'my'
                    ? 'ကူးယူပြီး'
                    : 'Copied!'
                  : lang === 'my'
                    ? 'firestore.rules ကူးမည်'
                    : 'Copy firestore.rules'}
              </button>
              <a
                href={firebaseRulesConsoleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border border-red-300 dark:border-red-700 text-red-700 dark:text-red-200 px-3 py-1.5 text-[11px] font-bold hover:bg-red-100/60 dark:hover:bg-red-900/40 whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {lang === 'my' ? 'Firebase Rules ဖွင့်မည်' : 'Open Firebase Rules'}
              </a>
              {onRetryCloudSync && (
                <button
                  type="button"
                  onClick={onRetryCloudSync}
                  className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl bg-[#1E2538] text-[#FFCE00] px-3 py-1.5 text-[11px] font-bold cursor-pointer interactive-press whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {lang === 'my' ? 'ပြန်ချိတ်မည်' : 'Retry Sync'}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Prompt to sync local catalog to Firestore if Cloud is still empty */}
      {(isDbEmpty || (isFirebaseConfigured && isCloudCatalogEmpty && currentUser.provider !== 'demo')) && (
        <div className="rounded-3xl bg-[#FFF9E0] dark:bg-yellow-950/30 border border-[#FFCE00]/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-[#1E2538] dark:text-[#FFCE00] flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-600 dark:text-[#FFCE00]" />
              {isDbEmpty
                ? lang === 'my'
                  ? 'Database အချက်အလက် မရှိသေးပါ'
                  : 'Your database is empty'
                : lang === 'my'
                  ? 'Cloud Firestore ထဲသို့ ကားစာရင်း မတင်ရသေးပါ'
                  : 'Cloud Firestore catalog is not initialized yet'}
            </h2>
            <p className="text-xs text-slate-700 dark:text-slate-300 max-w-xl">
              {lang === 'my'
                ? 'စက်အားလုံးတွင် တူညီသော EV ကားများနှင့် ခရီးစဉ်များ မြင်ရစေရန် Seed Cloud Data ကို နှိပ်ပါ။'
                : 'Seed EV cars, sample trips, and owner permissions to Firestore so all devices stay synced.'}
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedClick}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FFCE00] hover:bg-yellow-300 disabled:opacity-60 px-5 py-2 text-sm font-extrabold text-[#1E2538] cursor-pointer whitespace-nowrap shrink-0 interactive-press"
          >
            {seeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Sync / Seed Cloud Data
          </button>
        </div>
      )}

      {/* UI-Kit 2-Up Primary Golden/Amber Cards + 2 Crisp White Analytics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-3xl bg-[#FFCE00] p-4 sm:p-5 text-[#1E2538] shadow-[0_10px_24px_-10px_rgba(255,206,0,0.6)]">
          <p className="text-xs font-bold opacity-80">{t.admin.statSeatsSold}</p>
          <p className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold tabular-nums">
            {analytics.seatsSold}
            <span className="text-sm font-bold opacity-65">
              {' '}
              / {analytics.totalSeatCapacity}
            </span>
          </p>
        </div>
        <div className="rounded-3xl bg-[#FF9E1A] p-4 sm:p-5 text-[#1E2538] shadow-[0_10px_24px_-10px_rgba(255,158,26,0.55)]">
          <p className="text-xs font-bold opacity-85">{t.admin.statRevenue}</p>
          <p className="mt-1.5 font-mono text-base sm:text-xl font-extrabold tabular-nums whitespace-nowrap">
            {formatMmk(analytics.estimatedRevenueMmk)}
          </p>
        </div>
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-[0_8px_24px_-10px_rgba(15,23,42,0.08)] p-4 sm:p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.admin.statCharters}</p>
          <p className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-[#1E2538] dark:text-white tabular-nums">
            {analytics.chartersCount}
          </p>
        </div>
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-[0_8px_24px_-10px_rgba(15,23,42,0.08)] p-4 sm:p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.admin.statOccupancy}</p>
          <p className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-[#1E2538] dark:text-[#FFCE00] tabular-nums">
            {analytics.occupancyRate}%
          </p>
        </div>
      </div>

      {/* Customer Booking Notifications directly beneath the 4-card analytics row */}
      <section
        data-testid="admin-notifications-section"
        aria-label={lang === 'my' ? 'ဖောက်သည် ဘိုကင် အကြောင်းကြားချက်များ' : 'Booking Notifications'}
        className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)] overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-xl bg-[#FFCE00] text-[#1E2538] flex items-center justify-center shrink-0">
              <Bell className="h-4 w-4" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm sm:text-base font-extrabold text-[#1E2538] dark:text-white">
                  {lang === 'my' ? 'ဘိုကင် အကြောင်းကြားချက်များ' : 'Booking Notifications'}
                </h2>
                {unreadAdminNotifIds.length > 0 && (
                  <span className="inline-flex items-center rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white tabular-nums">
                    {unreadAdminNotifIds.length} {lang === 'my' ? 'အသစ်' : 'new'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'my'
                  ? 'ဖောက်သည်များ ဘိုကင်တင်သည့်အခါ အချက်အလက်အကျဉ်းချုပ်ကို ဤနေရာတွင် ချက်ချင်းပြသပါမည်'
                  : 'Instant brief summary whenever a customer submits a seat or charter booking'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={requestingAdminNotif || browserNotifPerm === 'unsupported'}
              onClick={() => void handleEnableAdminNotifs()}
              data-testid="admin-enable-notif-btn"
              className={`min-h-[34px] inline-flex items-center gap-1 rounded-xl px-2.5 text-xs font-extrabold cursor-pointer interactive-press disabled:opacity-50 ${
                browserNotifPerm === 'granted'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                  : browserNotifPerm === 'denied'
                    ? 'bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                    : 'bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538] shadow-2xs'
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
              {requestingAdminNotif
                ? '...'
                : browserNotifPerm === 'granted'
                  ? lang === 'my'
                    ? 'PWA ဖွင့်ပြီး · စမ်းသပ်'
                    : 'PWA Alerts On · Test'
                  : browserNotifPerm === 'denied'
                    ? lang === 'my'
                      ? 'အသိပေးချက် ပိတ်ထားသည်'
                      : 'Alerts Blocked'
                    : browserNotifPerm === 'unsupported'
                      ? lang === 'my'
                        ? 'မပံ့ပိုးပါ'
                        : 'Unsupported'
                      : lang === 'my'
                        ? 'Browser / PWA ဖွင့်မည်'
                        : 'Enable PWA Alerts'}
            </button>
            {unreadAdminNotifIds.length > 0 && onMarkAllNotificationsRead && (
              <button
                type="button"
                onClick={() => onMarkAllNotificationsRead(unreadAdminNotifIds)}
                className="min-h-[34px] inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-3 text-xs font-bold text-[#1E2538] dark:text-slate-200 cursor-pointer interactive-press"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {lang === 'my' ? 'အားလုံးဖတ်ပြီး' : 'Mark all read'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotifsExpanded((v) => !v)}
              aria-expanded={notifsExpanded}
              className="min-h-[34px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {notifsExpanded ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>{lang === 'my' ? 'ခေါက်သိမ်း' : 'Hide'}</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>
                    {lang === 'my' ? 'ကြည့်ရန်' : 'Show'} ({notifications.length})
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {(browserNotifPerm === 'default' && !adminNotifPromptDismissed) ||
        browserNotifPerm === 'denied' ||
        adminNotifFeedback ? (
          <div
            data-testid="admin-pwa-notif-prompt"
            className={`px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
              browserNotifPerm === 'denied'
                ? 'bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                : browserNotifPerm === 'granted'
                  ? 'bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                  : 'bg-[#FFFDF2] dark:bg-yellow-950/20 text-[#1E2538] dark:text-slate-100'
            }`}
          >
            <div className="min-w-0">
              <p className="font-extrabold">
                {browserNotifPerm === 'denied'
                  ? lang === 'my'
                    ? 'Admin Browser / PWA အသိပေးချက် ပိတ်ထားပါသည်'
                    : 'Admin Browser / PWA Notifications Blocked'
                  : browserNotifPerm === 'granted'
                    ? adminNotifFeedback
                    : lang === 'my'
                      ? 'Admin Browser / PWA အသိပေးချက် ဖွင့်ထားပါ'
                      : 'Turn On Admin Browser / PWA Notifications'}
              </p>
              <p className="text-[11px] opacity-85 mt-0.5">
                {browserNotifPerm === 'denied'
                  ? adminNotifFeedback ??
                    (lang === 'my'
                      ? 'ဘရောက်ဇာ URL ဘေးရှိ Lock/Site Settings မှ Notifications ကို Allow ပြောင်းပေးပါ။'
                      : 'Allow notifications in your browser or installed PWA settings to receive booking alerts.')
                  : browserNotifPerm === 'granted'
                    ? lang === 'my'
                      ? 'ဘိုကင်အသစ်များနှင့် ယာဉ်မောင်းအခြေအနေများကို ချက်ချင်းပြသပေးပါမည်။'
                      : 'Live booking and dispatch alerts are active.'
                    : lang === 'my'
                      ? 'ဖောက်သည် ဘိုကင်အသစ်တင်တိုင်း Browser သို့မဟုတ် PWA တွင် ချက်ချင်းသတိပေးချက် ပေါ်လာစေရန် ဖွင့်ပါ။'
                      : 'Get immediate browser or PWA popups whenever customers submit bookings or drivers update trips.'}
              </p>
            </div>

            {browserNotifPerm === 'default' && (
              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  onClick={() => {
                    savePermissionPromptDismissed(
                      'evernew_admin_pwa_notif_dismissed_v1',
                      true
                    );
                    setAdminNotifPromptDismissed(true);
                  }}
                  className="min-h-[32px] rounded-xl px-2.5 text-[11px] font-bold text-slate-500 hover:text-[#1E2538] dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  {lang === 'my' ? 'နောက်မှ' : 'Later'}
                </button>
                <button
                  type="button"
                  disabled={requestingAdminNotif}
                  onClick={() => void handleEnableAdminNotifs()}
                  data-testid="admin-enable-notif-banner-btn"
                  className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-3 text-xs font-extrabold text-[#1E2538] cursor-pointer interactive-press shadow-2xs"
                >
                  <Bell className="h-3.5 w-3.5" />
                  {lang === 'my'
                    ? 'Browser / PWA အသိပေးချက် ဖွင့်မည်'
                    : 'Turn On Admin PWA Alerts'}
                </button>
              </div>
            )}
          </div>
        ) : null}

        {notifsExpanded && (
          <>
            {notifications.length === 0 ? (
              <p className="px-5 py-4 text-xs text-slate-500 dark:text-slate-400">
                {lang === 'my'
                  ? 'ဖောက်သည် ဘိုကင်အသစ် အကြောင်းကြားချက် မရှိသေးပါ။'
                  : 'No customer booking alerts yet.'}
              </p>
            ) : (
              <>
                <div className="max-h-[250px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {notifsPagination.items.map((notif) => {
                    const matchedBooking = db.bookings.find((b) => b.id === notif.bookingId);
                    const isPendingBooking = matchedBooking?.status === 'Pending';
                    const timeText = new Date(notif.createdAt).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    return (
                      <div
                        key={notif.id}
                        className={`px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                          notif.read
                            ? 'bg-white dark:bg-slate-900'
                            : 'bg-[#FFFDF2] dark:bg-yellow-950/20'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onMarkNotificationRead?.(notif.id);
                            if (matchedBooking && onInspectBooking) {
                              onInspectBooking(matchedBooking);
                            } else {
                              setSubTab('bookings');
                            }
                          }}
                          className="flex-1 min-w-0 text-left space-y-0.5 cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            {!notif.read && (
                              <span
                                aria-label="Unread"
                                className="h-2 w-2 rounded-full bg-red-600 shrink-0"
                              />
                            )}
                            <span className="font-mono text-xs font-extrabold text-red-600 dark:text-[#FFCE00]">
                              {notif.referenceCode}
                            </span>
                            {matchedBooking && (
                              <span
                                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold ${STATUS_STYLES[matchedBooking.status]}`}
                              >
                                {matchedBooking.status}
                              </span>
                            )}
                            <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                              {notif.bookingType === 'charter'
                                ? t.admin.filterCharter
                                : t.admin.filterSeat}
                            </span>
                            <span className="text-xs font-bold text-[#1E2538] dark:text-white truncate">
                              {notif.passengerName}
                            </span>
                            <span className="text-[11px] font-mono font-extrabold text-[#1E2538] dark:text-[#FFCE00] tabular-nums">
                              {formatMmk(Number(notif.totalFareMmk) || 0)}
                            </span>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                              {timeText}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                            {lang === 'my' ? notif.messageMy : notif.messageEn}
                          </p>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {matchedBooking &&
                            isPendingBooking &&
                            onApproveDispatchBooking && (
                              <button
                                type="button"
                                onClick={() => {
                                  onMarkNotificationRead?.(notif.id);
                                  openDispatchModal(matchedBooking);
                                }}
                                className="min-h-[32px] inline-flex items-center gap-1 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-2.5 text-[11px] font-extrabold text-[#1E2538] cursor-pointer interactive-press whitespace-nowrap"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {lang === 'my' ? 'အတည်ပြု / ပို့' : 'Confirm'}
                              </button>
                            )}

                          {onDismissNotification && (
                            <button
                              type="button"
                              onClick={() => onDismissNotification(notif.id)}
                              aria-label={`Dismiss ${notif.referenceCode}`}
                              className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <TablePagination
                  page={notifsPagination.page}
                  totalPages={notifsPagination.totalPages}
                  totalItems={notifsPagination.totalItems}
                  startIndex={notifsPagination.startIndex}
                  endIndex={notifsPagination.endIndex}
                  pageSize={ADMIN_PAGE_SIZE}
                  lang={lang}
                  onPageChange={setNotifsPage}
                />
              </>
            )}
          </>
        )}
      </section>

      {/* Admin Section Buttons (Balanced 3x3 mobile/tablet, 9-up row on desktop) */}
      <nav
        aria-label="Admin navigation"
        className="grid grid-cols-3 lg:grid-cols-9 gap-2 p-2 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-xs rounded-2xl"
      >
        {adminNavItems.map((item) => {
          const active = subTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSubTab(item.key)}
              aria-current={active ? 'page' : undefined}
              title={item.label}
              className={`relative w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer interactive-press border ${
                active
                  ? 'bg-[#FFCE00] border-[#E5B800] text-[#1E2538] shadow-xs'
                  : 'bg-[#F5F6FA] dark:bg-slate-800/80 border-slate-200/70 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-[#1E2538] dark:hover:text-white'
              }`}
            >
              <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center [&>svg]:h-4 [&>svg]:w-4">
                {item.icon}
              </span>
              <span className="truncate">{item.shortLabel}</span>
              {item.badge ? (
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold text-white tabular-nums">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Tab Content */}
      {subTab === 'bookings' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setBookingsPage(1);
                }}
                placeholder={t.common.search}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 pl-9 pr-3 text-sm focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/40"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Filter booking type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value as 'all' | BookingType);
                  setBookingsPage(1);
                }}
                className="flex-1 sm:flex-none min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="all">{t.common.all}</option>
                <option value="seat">{t.admin.filterSeat}</option>
                <option value="charter">{t.admin.filterCharter}</option>
              </select>
              <select
                aria-label="Filter booking status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'all' | BookingStatus);
                  setBookingsPage(1);
                }}
                className="flex-1 sm:flex-none min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="all">{t.common.all}</option>
                {BOOKING_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <button
                type="button"
                data-testid="admin-bookings-onbehalf-btn"
                onClick={() => setOnBehalfOpen(true)}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-3.5 text-xs font-extrabold text-[#1E2538] shadow-xs cursor-pointer whitespace-nowrap shrink-0 interactive-press"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {lang === 'my' ? 'ဖုန်း/ကောင်တာ ဘိုကင်' : 'New Call Booking'}
                </span>
                <span className="sm:hidden">{lang === 'my' ? 'ဘိုကင်' : 'Book'}</span>
              </button>
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            {filteredBookings.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {t.admin.noBookings}
              </p>
            ) : (
              <>
                {/* Mobile Zero-Overflow Vertical Booking Cards */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {bookingsPagination.items.map((booking) => {
                    const veh = vehicleMap.get(booking.vehicleId);
                    const isPaid = booking.paymentStatus === 'paid';
                    const confirming = confirmingPayId === booking.id;
                    return (
                      <div key={booking.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {onInspectBooking ? (
                                <button
                                  type="button"
                                  onClick={() => onInspectBooking(booking)}
                                  className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-red-600 dark:text-[#FFCE00] cursor-pointer"
                                >
                                  {isPaid ? (
                                    <ReceiptText className="h-3.5 w-3.5" />
                                  ) : (
                                    <FileText className="h-3.5 w-3.5" />
                                  )}
                                  {booking.referenceCode}
                                </button>
                              ) : (
                                <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                                  {booking.referenceCode}
                                </span>
                              )}
                              <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                {booking.type === 'charter'
                                  ? t.admin.filterCharter
                                  : t.admin.filterSeat}
                              </span>
                            </div>
                            <p className="text-sm font-extrabold text-[#1E2538] dark:text-white mt-0.5 truncate">
                              {booking.passengerName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {booking.passengerPhone} · {booking.paymentMethod}
                            </p>
                          </div>
                          <span className="font-mono text-sm font-extrabold text-[#1E2538] dark:text-white tabular-nums shrink-0">
                            {formatMmk(booking.totalFareMmk)}
                          </span>
                        </div>

                        <div className="rounded-xl bg-[#F5F6FA] dark:bg-slate-800/60 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                          <p className="font-bold text-[#1E2538] dark:text-slate-100">
                            {getRouteLabel(booking.route, lang)}
                          </p>
                          <p className="tabular-nums">
                            {booking.date} · {formatTimeDisplay(booking.time)} ·{' '}
                            {veh?.name ?? booking.vehicleId} ·{' '}
                            <span className="font-mono font-bold">{renderSeatLabel(booking)}</span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isPaid ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                                <BadgeCheck className="h-3.5 w-3.5" />
                                {t.ticket.statusPaid}
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={confirming || booking.status === 'Cancelled'}
                                onClick={() => void handleConfirmPaymentClick(booking)}
                                className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-[#FFCE00] hover:bg-yellow-300 disabled:opacity-45 px-2.5 text-[11px] font-extrabold text-[#1E2538] cursor-pointer whitespace-nowrap"
                              >
                                {confirming ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="h-3 w-3" />
                                )}
                                {lang === 'my' ? 'ငွေအတည်ပြု' : 'Confirm Paid'}
                              </button>
                            )}

                            {booking.status !== 'Cancelled' &&
                              booking.status !== 'Completed' &&
                              onApproveDispatchBooking && (
                                <button
                                  type="button"
                                  onClick={() => openDispatchModal(booking)}
                                  className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-[#1E2538] text-[#FFCE00] px-2.5 text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
                                >
                                  <Send className="h-3 w-3" />
                                  {booking.status === 'Pending'
                                    ? lang === 'my'
                                      ? 'အတည်ပြု/ပို့'
                                      : 'Confirm & Dispatch'
                                    : lang === 'my'
                                      ? 'Driver ပို့'
                                      : 'Dispatch'}
                                </button>
                              )}
                          </div>

                          <select
                            aria-label={`Mobile status for ${booking.referenceCode}`}
                            value={booking.status}
                            onChange={(e) =>
                              void onUpdateBookingStatus(
                                booking,
                                e.target.value as BookingStatus
                              )
                            }
                            className={`min-h-[34px] rounded-lg border px-2 text-xs font-bold cursor-pointer ${STATUS_STYLES[booking.status]}`}
                          >
                            {BOOKING_STATUSES.map((st) => (
                              <option
                                key={st}
                                value={st}
                                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                              >
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">{t.ticket.referenceCode}</th>
                      <th className="px-4 py-3">{t.ticket.passenger}</th>
                      <th className="px-4 py-3">{t.ticket.route}</th>
                      <th className="px-4 py-3">{t.ticket.seats}</th>
                      <th className="px-4 py-3 text-right">{t.ticket.total}</th>
                      <th className="px-4 py-3">
                        {lang === 'my' ? 'ယာဉ်မောင်း / Dispatch' : 'Dispatch & Driver'}
                      </th>
                      <th className="px-4 py-3">
                        {lang === 'my' ? 'ငွေပေးချေမှု' : 'Payment'}
                      </th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {bookingsPagination.items.map((booking) => {
                      const veh = vehicleMap.get(booking.vehicleId);
                      const isPaid = booking.paymentStatus === 'paid';
                      const confirming = confirmingPayId === booking.id;
                      const ds = normalizeBookingDispatchStatus(booking);
                      return (
                        <tr key={booking.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              {onInspectBooking ? (
                                <button
                                  type="button"
                                  onClick={() => onInspectBooking(booking)}
                                  className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-red-600 dark:text-[#FFD302] hover:underline cursor-pointer"
                                  title={isPaid ? t.ticket.receiptTitle : t.ticket.invoiceTitle}
                                >
                                  {isPaid ? (
                                    <ReceiptText className="h-3.5 w-3.5" />
                                  ) : (
                                    <FileText className="h-3.5 w-3.5" />
                                  )}
                                  {booking.referenceCode}
                                </button>
                              ) : (
                                <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                                  {booking.referenceCode}
                                </span>
                              )}
                            </div>
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                              {booking.type === 'charter' ? t.admin.filterCharter : t.admin.filterSeat}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {booking.passengerName}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {booking.passengerPhone} · {booking.paymentMethod}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="text-slate-800 dark:text-slate-200 block">
                              {getRouteLabel(booking.route, lang)}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {booking.date} · {formatTimeDisplay(booking.time)} ·{' '}
                              {veh?.name ?? booking.vehicleId}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {renderSeatLabel(booking)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right font-mono text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                            {formatMmk(booking.totalFareMmk)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              {booking.assignedDriverName ? (
                                <div className="space-y-1">
                                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1E2538] dark:text-slate-100">
                                    <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                                    {booking.assignedDriverName}
                                  </span>
                                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    {ds.replace(/_/g, ' ')}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  {booking.status === 'Pending'
                                    ? lang === 'my'
                                      ? 'အတည်ပြုရန် စောင့်ဆိုင်း'
                                      : 'Awaiting Approval'
                                    : lang === 'my'
                                      ? 'Driver မသတ်မှတ်ရသေး'
                                      : 'Unassigned'}
                                </span>
                              )}

                              {booking.status !== 'Cancelled' &&
                                booking.status !== 'Completed' &&
                                onApproveDispatchBooking && (
                                  <button
                                    type="button"
                                    data-testid={`dispatch-btn-${booking.referenceCode}`}
                                    onClick={() => openDispatchModal(booking)}
                                    className={`min-h-[30px] inline-flex items-center gap-1 rounded-lg px-2.5 text-[11px] font-extrabold cursor-pointer interactive-press whitespace-nowrap ${
                                      booking.status === 'Pending'
                                        ? 'bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538]'
                                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#1E2538] dark:text-slate-100'
                                    }`}
                                  >
                                    <Send className="h-3 w-3" />
                                    {booking.status === 'Pending'
                                      ? lang === 'my'
                                        ? 'အတည်ပြု & Dispatch'
                                        : 'Confirm & Dispatch'
                                      : lang === 'my'
                                        ? 'Driver ပြောင်း'
                                        : 'Assign'}
                                  </button>
                                )}
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {isPaid ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                                <BadgeCheck className="h-3.5 w-3.5" />
                                {t.ticket.statusPaid}
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={confirming || booking.status === 'Cancelled'}
                                onClick={() => void handleConfirmPaymentClick(booking)}
                                className="min-h-[32px] inline-flex items-center gap-1 rounded-lg bg-[#FFCE00] hover:bg-yellow-300 disabled:opacity-45 px-2.5 py-1 text-[11px] font-extrabold text-[#1E2538] cursor-pointer interactive-press whitespace-nowrap"
                              >
                                {confirming ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="h-3 w-3" />
                                )}
                                {lang === 'my' ? 'ငွေအတည်ပြု' : 'Confirm Payment'}
                              </button>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <select
                              aria-label={`Status for ${booking.referenceCode}`}
                              value={booking.status}
                              onChange={(e) =>
                                void onUpdateBookingStatus(
                                  booking,
                                  e.target.value as BookingStatus
                                )
                              }
                              className={`min-h-[34px] rounded-lg border px-2 text-xs font-bold cursor-pointer ${STATUS_STYLES[booking.status]}`}
                            >
                              {BOOKING_STATUSES.map((st) => (
                                <option
                                  key={st}
                                  value={st}
                                  className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                                >
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
                <TablePagination
                  page={bookingsPagination.page}
                  totalPages={bookingsPagination.totalPages}
                  totalItems={bookingsPagination.totalItems}
                  startIndex={bookingsPagination.startIndex}
                  endIndex={bookingsPagination.endIndex}
                  pageSize={ADMIN_PAGE_SIZE}
                  lang={lang}
                  onPageChange={setBookingsPage}
                />
              </>
            )}
          </div>
        </div>
      )}

      {subTab === 'operations' && (
        <AdminOperationsPanel
          bookings={db.bookings}
          vehicles={db.vehicles}
          drivers={drivers}
          driverLocations={driverLocations}
          lang={lang}
          t={t}
          onInspectBooking={onInspectBooking}
          onUpdateBookingStatus={onUpdateBookingStatus}
          onApproveDispatchBooking={onApproveDispatchBooking}
          onConfirmPayment={onConfirmPayment}
        />
      )}

      {subTab === 'seatSales' && (
        <AdminSeatSalesPanel
          trips={db.trips}
          vehicles={db.vehicles}
          bookings={db.bookings}
          initialTripId={focusTripId}
          lang={lang}
          t={t}
          onUpdateTrip={onUpdateTrip}
          onAdminSellSeats={onAdminSellSeats}
          onConfirmPayment={onConfirmPayment}
          onUpdateBookingStatus={onUpdateBookingStatus}
          onInspectBooking={onInspectBooking}
        />
      )}

      {subTab === 'trips' && (
        <AdminTripsPanel
          vehicles={db.vehicles}
          trips={db.trips}
          bookings={db.bookings}
          lang={lang}
          t={t}
          onPublishTrip={onPublishTrip}
          onDeleteTrip={onDeleteTrip}
          onManageSeats={(tripId) => {
            setFocusTripId(tripId);
            setSubTab('seatSales');
          }}
          onInspectBooking={onInspectBooking}
        />
      )}

      {subTab === 'fleet' && (
        <AdminFleetPanel
          vehicles={db.vehicles}
          drivers={drivers}
          trips={db.trips}
          bookings={db.bookings}
          lang={lang}
          t={t}
          onAddVehicle={onAddVehicle}
          onUpdateVehicle={onUpdateVehicle}
          onRequestDeleteVehicle={(v) => setVehicleToDelete(v)}
        />
      )}

      {subTab === 'drivers' && onSaveDriver && onDeleteDriver && (
        <AdminDriversPanel
          drivers={drivers}
          vehicles={db.vehicles}
          bookings={db.bookings}
          settlements={driverSettlements}
          currentAdminEmail={currentUser.email}
          lang={lang}
          t={t}
          onSaveDriver={onSaveDriver}
          onDeleteDriver={onDeleteDriver}
          onRecordCashSettlement={onRecordCashSettlement}
          onDeleteCashSettlement={onDeleteCashSettlement}
        />
      )}

      {subTab === 'erp' && (
        <AdminErpPanel
          currentUser={currentUser}
          vehicles={db.vehicles}
          trips={db.trips}
          bookings={db.bookings}
          expenses={expenses}
          lang={lang}
          t={t}
          onAddExpense={onAddExpense}
          onDeleteExpense={onDeleteExpense}
          onConfirmPayment={onConfirmPayment}
          onInspectBooking={onInspectBooking}
        />
      )}

      {/* Multi-Admin Account Management Tab */}
      {subTab === 'admins' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddAdminSubmit}
            className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#FFD302] text-slate-950 flex items-center justify-center shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {lang === 'my' ? 'Staff / Admin အကောင့်အသစ် ဖန်တီးရန်' : 'Create Staff / Admin Account'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'my'
                    ? 'ဝန်ထမ်းအီးမေးလ်နှင့် စကားဝှက် သတ်မှတ်ပေးပါက Profile မှ Email + Password ဖြင့် တိုက်ရိုက် ဝင်ရောက်နိုင်ပါမည်။'
                    : 'Set an email and login password so your staff member can sign in directly and access Admin Console.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4 space-y-1">
                <label
                  htmlFor="new-staff-email"
                  className="block text-[11px] font-bold text-slate-600 dark:text-slate-300"
                >
                  {lang === 'my' ? 'ဝန်ထမ်း အီးမေးလ်' : 'Staff Email'}
                </label>
                <input
                  id="new-staff-email"
                  type="email"
                  required
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="staff@evernewev.com"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 px-3 text-sm focus:bg-white dark:focus:bg-slate-900 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/40"
                />
              </div>

              <div className="sm:col-span-3 space-y-1">
                <label
                  htmlFor="new-staff-name"
                  className="block text-[11px] font-bold text-slate-600 dark:text-slate-300"
                >
                  {lang === 'my' ? 'အမည်' : 'Display Name'}
                </label>
                <input
                  id="new-staff-name"
                  type="text"
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  placeholder={lang === 'my' ? 'ဝန်ထမ်းအမည်' : 'Staff Name'}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 px-3 text-sm focus:bg-white dark:focus:bg-slate-900 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/40"
                />
              </div>

              <div className="sm:col-span-3 space-y-1">
                <label
                  htmlFor="new-staff-password"
                  className="block text-[11px] font-bold text-slate-600 dark:text-slate-300"
                >
                  {lang === 'my' ? 'ဝင်ရောက်မည့် စကားဝှက်' : 'Login Password'}
                </label>
                <div className="relative">
                  <KeyRound className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="new-staff-password"
                    type={showNewAdminPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={newAdminPassword}
                    onChange={(e) => setNewAdminPassword(e.target.value)}
                    placeholder={lang === 'my' ? 'အနည်းဆုံး ၆ လုံး' : 'Min 6 characters'}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 pl-8 pr-9 text-sm focus:bg-white dark:focus:bg-slate-900 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewAdminPassword((v) => !v)}
                    aria-label={showNewAdminPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showNewAdminPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label
                  htmlFor="new-staff-role"
                  className="block text-[11px] font-bold text-slate-600 dark:text-slate-300"
                >
                  {lang === 'my' ? 'ရာထူး' : 'Role'}
                </label>
                <div className="flex gap-2">
                  <select
                    id="new-staff-role"
                    value={newAdminRole}
                    onChange={(e) => setNewAdminRole(e.target.value as 'admin' | 'owner')}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100"
                  >
                    <option value="admin">Admin</option>
                    <option value="owner">Owner</option>
                  </select>
                </div>
              </div>

              <div className="sm:col-span-12 flex justify-end">
                <button
                  type="submit"
                  disabled={addingAdmin}
                  className="w-full sm:w-auto min-w-[140px] min-h-[42px] px-5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer interactive-press"
                >
                  {addingAdmin ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  {addingAdmin
                    ? lang === 'my'
                      ? 'ဖန်တီးနေသည်...'
                      : 'Creating...'
                    : lang === 'my'
                      ? 'အကောင့် ဖန်တီးမည်'
                      : 'Create Staff Account'}
                </button>
              </div>
            </div>

            {adminMsg && (
              <p
                role="status"
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold border ${
                  adminMsg.kind === 'ok'
                    ? 'bg-yellow-50 dark:bg-yellow-950/40 text-amber-900 dark:text-[#FFD302] border-yellow-300 dark:border-yellow-700/70'
                    : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/70'
                }`}
              >
                {adminMsg.text}
              </p>
            )}
          </form>

          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {adminsPagination.items.map((admin) => {
                const isPrimary = admin.email.toLowerCase() === PRIMARY_OWNER_EMAIL;
                return (
                  <div
                    key={admin.email}
                    className="px-5 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {admin.displayName}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            admin.role === 'owner'
                              ? 'bg-slate-900 dark:bg-[#FFD302] text-white dark:text-slate-950'
                              : 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                          }`}
                        >
                          {admin.role}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                        {admin.email}
                      </p>
                    </div>

                    {isPrimary ? (
                      <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 shrink-0">
                        {lang === 'my' ? 'မူလပိုင်ရှင်' : 'Primary Owner'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onDeleteAdmin(admin.email)}
                        aria-label={`Remove admin ${admin.email}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/50 px-2.5 py-1.5 text-xs font-bold text-red-700 dark:text-red-300 cursor-pointer shrink-0 interactive-press"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t.common.delete}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <TablePagination
              page={adminsPagination.page}
              totalPages={adminsPagination.totalPages}
              totalItems={adminsPagination.totalItems}
              startIndex={adminsPagination.startIndex}
              endIndex={adminsPagination.endIndex}
              pageSize={ADMIN_PAGE_SIZE}
              lang={lang}
              onPageChange={setAdminsPage}
            />
          </div>
        </div>
      )}

      {subTab === 'data' && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.admin.tabData}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                {lang === 'my'
                  ? 'Firebase Spark Plan (အခမဲ့) ဖြင့် Storage မလိုဘဲ Firestore collections (cars, trips, bookings, users, admins) တွင် သိမ်းဆည်းပါသည်။'
                  : 'Built for Firebase Spark free plan (no Storage needed). Uses Firestore collections: cars, trips, bookings, users, and admins.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-[#FFD302] hover:bg-slate-800 dark:hover:bg-yellow-300 px-4 py-2 text-sm font-bold text-white dark:text-slate-950 cursor-pointer interactive-press"
            >
              <Download className="h-4 w-4" />
              {t.admin.exportJsonBtn}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-4 py-2 text-sm font-bold text-slate-900 dark:text-slate-100 cursor-pointer interactive-press"
            >
              <Upload className="h-4 w-4" />
              {t.admin.importJsonBtn}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />

            <button
              type="button"
              disabled={resetting}
              onClick={() => setResetOpen(true)}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/50 border border-red-200 dark:border-red-800/70 px-4 py-2 text-sm font-bold text-red-700 dark:text-red-300 cursor-pointer interactive-press disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {resetting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              {resetting
                ? lang === 'my'
                  ? 'ပြန်လည်စတင်နေသည်...'
                  : 'Resetting...'
                : t.admin.resetDemoBtn}
            </button>
          </div>

          {dataMessage && (
            <p
              className={`rounded-xl px-4 py-2.5 text-xs font-semibold border ${
                dataMessage.kind === 'ok'
                  ? 'bg-yellow-50 dark:bg-yellow-950/40 text-amber-900 dark:text-[#FFD302] border-yellow-300 dark:border-yellow-700/70'
                  : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/70'
              }`}
            >
              {dataMessage.text}
            </p>
          )}

          {isFirebaseConfigured && (
            <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-extrabold text-[#1E2538] dark:text-white">
                  {lang === 'my' ? 'Firestore Security Rules (Publish လုပ်ရန်)' : 'Firestore Security Rules'}
                  {firebaseProjectId ? ` · ${firebaseProjectId} (${firebaseDatabaseId})` : ''}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {lang === 'my'
                    ? 'Firebase Console → Firestore Database → Rules သို့ သွား၍ Paste လုပ်ပြီး Publish နှိပ်ပါ (Vercel deploy တစ်ခုတည်းဖြင့် Rules မပြောင်းပါ)။'
                    : 'Copy and publish these rules in Firebase Console → Firestore Database → Rules so fleet & bookings sync across devices.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyRules()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538] px-3.5 py-1.5 text-xs font-extrabold cursor-pointer interactive-press whitespace-nowrap"
                >
                  {rulesCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {rulesCopied
                    ? lang === 'my'
                      ? 'ကူးယူပြီး'
                      : 'Copied!'
                    : lang === 'my'
                      ? 'firestore.rules ကူးမည်'
                      : 'Copy firestore.rules'}
                </button>
                <a
                  href={firebaseRulesConsoleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[#1E2538] dark:text-slate-100 px-3.5 py-1.5 text-xs font-bold whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {lang === 'my' ? 'Rules ဖွင့်မည်' : 'Open Console'}
                </a>
                {onRetryCloudSync && (
                  <button
                    type="button"
                    onClick={onRetryCloudSync}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1E2538] text-[#FFCE00] px-3.5 py-1.5 text-xs font-bold cursor-pointer interactive-press whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {lang === 'my' ? 'ပြန်ချိတ်မည်' : 'Retry Sync'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={resetOpen}
        destructive
        title={t.admin.resetConfirmTitle}
        message={t.admin.resetConfirmMsg}
        confirmLabel={t.common.confirm}
        cancelLabel={t.common.cancel}
        onCancel={() => setResetOpen(false)}
        onConfirm={() => void handleConfirmReset()}
      />

      <ConfirmModal
        open={!!vehicleToDelete}
        destructive
        title={t.admin.deleteVehicleTitle}
        message={`${vehicleToDelete?.model ?? ''} (${vehicleToDelete?.plateNumber ?? ''}) — ${t.admin.deleteVehicleMsg}`}
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        onCancel={() => setVehicleToDelete(null)}
        onConfirm={() => void handleConfirmDeleteVehicle()}
      />
      <AdminOnBehalfBookingModal
        open={onBehalfOpen}
        trips={db.trips}
        vehicles={db.vehicles}
        bookings={db.bookings}
        lang={lang}
        t={t}
        onClose={() => setOnBehalfOpen(false)}
        onAdminSellSeats={onAdminSellSeats}
        onAdminCreateCharter={onAdminCreateCharter}
      />

      {/* Confirm & Dispatch Booking to Driver Modal */}
      {dispatchBooking &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dispatch-modal-title"
          >
            <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131B2E] shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden animate-sheet-up sm:animate-panel-in pb-safe">
              <div className="h-2 w-full bg-[#FFCE00]" />
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3
                  id="dispatch-modal-title"
                  className="font-display text-base font-extrabold text-[#1E2538] dark:text-white"
                >
                  {lang === 'my'
                    ? 'ဘိုကင်အတည်ပြုပြီး Driver တာဝန်ပေးမည်'
                    : 'Confirm Booking & Dispatch Driver'}
                </h3>
                <button
                  type="button"
                  onClick={() => setDispatchBooking(null)}
                  aria-label={t.common.close}
                  className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={(e) => void handleDispatchSubmit(e)} className="p-5 space-y-4">
                <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/70 p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-extrabold text-red-600 dark:text-[#FFCE00]">
                      {dispatchBooking.referenceCode}
                    </span>
                    <span className="font-bold text-[#1E2538] dark:text-white">
                      {formatMmk(dispatchBooking.totalFareMmk)}
                    </span>
                  </div>
                  <p className="font-bold text-[#1E2538] dark:text-white">
                    {dispatchBooking.passengerName} · {dispatchBooking.passengerPhone}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">
                    {getRouteLabel(dispatchBooking.route, lang)} · {dispatchBooking.date}{' '}
                    {formatTimeDisplay(dispatchBooking.time)}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    {dispatchBooking.pickupPoint} → {dispatchBooking.dropoffPoint}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="dispatch-driver-select"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    {lang === 'my'
                      ? 'တာဝန်ပေးမည့် ယာဉ်မောင်း ရွေးချယ်ပါ'
                      : 'Assign Driver Account'}
                  </label>
                  <select
                    id="dispatch-driver-select"
                    value={selectedDriverEmail}
                    onChange={(e) => setSelectedDriverEmail(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 text-sm font-semibold focus:border-[#E5B800] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/40"
                  >
                    <option value="">
                      {(() => {
                        const v = vehicleMap.get(dispatchBooking.vehicleId);
                        return v?.driverName
                          ? `${lang === 'my' ? 'ကားမူလယာဉ်မောင်း:' : 'Vehicle Driver:'} ${v.driverName}`
                          : lang === 'my'
                            ? 'Confirm သာလုပ်မည် (Driver မရွေးသေး)'
                            : 'Confirm booking only (assign driver later)';
                      })()}
                    </option>
                    {drivers
                      .filter((d) => d.active)
                      .map((dr) => (
                        <option key={dr.email} value={dr.email.toLowerCase()}>
                          {dr.fullName} ({dr.phone})
                        </option>
                      ))}
                  </select>
                </div>

                {dispatchErr && (
                  <p className="text-xs font-bold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 rounded-xl px-3 py-2">
                    {dispatchErr}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={dispatching}
                  data-testid="dispatch-confirm-submit"
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FFCE00] hover:bg-[#FFD93B] disabled:opacity-60 text-[#1E2538] text-sm font-extrabold shadow-sm cursor-pointer interactive-press"
                >
                  {dispatching ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  {lang === 'my'
                    ? 'အတည်ပြုပြီး Driver ထံ ပေးပို့မည်'
                    : 'Confirm Booking & Send to Driver'}
                </button>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
