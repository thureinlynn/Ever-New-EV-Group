import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Cloud,
  Database,
  Download,
  HardDrive,
  Loader2,
  LogOut,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AdminAccount,
  AppDatabase,
  Booking,
  BookingStatus,
  BookingType,
  Language,
  Trip,
  UserProfile,
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  computeDailyAnalytics,
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
  getSeatLayout,
  toLocalDateString,
} from '../utils/availability';
import { AdminFleetPanel } from './AdminFleetPanel';
import { AdminTripsPanel } from './AdminTripsPanel';
import { ConfirmModal } from './ConfirmModal';
import { appRepository } from '../services/repository';
import { PRIMARY_OWNER_EMAIL } from '../services/cloudRepository';
import { isFirebaseConfigured } from '../services/firebase';

type AdminSubTab = 'bookings' | 'trips' | 'fleet' | 'admins' | 'data';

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
    'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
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
  lang: Language;
  t: TranslationStrings;
  onBackToProfile: () => void;
  onLogout: () => void;
  onUpdateBookingStatus: (booking: Booking, status: BookingStatus) => void;
  onAddVehicle: (vehicle: Vehicle) => void;
  onUpdateVehicle: (vehicle: Vehicle) => void;
  onDeleteVehicle: (vehicleId: string) => void;
  onPublishTrip: (trip: Trip) => void;
  onDeleteTrip: (tripId: string) => void;
  onAddAdmin: (admin: AdminAccount) => Promise<{ ok: boolean; error?: string }>;
  onDeleteAdmin: (email: string) => Promise<{ ok: boolean; error?: string }>;
  onSeedInitialData: () => Promise<{ ok: boolean; error?: string }>;
  onReplaceDatabase: (next: AppDatabase) => void;
  onResetDemo: () => void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  currentUser,
  db,
  admins,
  lang,
  t,
  onBackToProfile,
  onLogout,
  onUpdateBookingStatus,
  onAddVehicle,
  onUpdateVehicle,
  onDeleteVehicle,
  onPublishTrip,
  onDeleteTrip,
  onAddAdmin,
  onDeleteAdmin,
  onSeedInitialData,
  onReplaceDatabase,
  onResetDemo,
}) => {
  const [subTab, setSubTab] = useState<AdminSubTab>('bookings');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | BookingType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [resetOpen, setResetOpen] = useState(false);
  const [vehicleToDelete, setVehicleToDelete] = useState<Vehicle | null>(null);
  const [dataMessage, setDataMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Admin account form state
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'admin' | 'owner'>('admin');
  const [adminMsg, setAdminMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const today = toLocalDateString(new Date());
  const isDbEmpty = db.vehicles.length === 0 && db.trips.length === 0;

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
                  ? 'မူလ EV ကားနှင့် ခရီးစဉ်များကို အောင်မြင်စွာ ထည့်သွင်းပြီးပါပြီ။'
                  : 'Initial EV cars, trips, and owner admin seeded successfully.',
            }
          : { kind: 'err', text: res.error ?? 'Seed failed.' }
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleAddAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminMsg(null);
    const cleanEmail = newAdminEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAdminMsg({
        kind: 'err',
        text: lang === 'my' ? 'မှန်ကန်သော အီးမေးလ် ထည့်ပါ။' : 'Please enter a valid email address.',
      });
      return;
    }

    const res = await onAddAdmin({
      email: cleanEmail,
      displayName: newAdminName.trim() || cleanEmail.split('@')[0],
      role: newAdminRole,
      active: true,
      addedBy: currentUser.email,
      createdAt: new Date().toISOString(),
    });

    if (res.ok) {
      setNewAdminEmail('');
      setNewAdminName('');
      setNewAdminRole('admin');
      setAdminMsg({
        kind: 'ok',
        text:
          lang === 'my'
            ? `${cleanEmail} ကို Admin အဖြစ် ထည့်သွင်းပြီးပါပြီ။`
            : `${cleanEmail} added as ${newAdminRole}.`,
      });
    } else {
      setAdminMsg({ kind: 'err', text: res.error ?? 'Could not add admin.' });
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

  return (
    <div className="space-y-5">
      {/* Clean Header Bar with Back to Profile */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackToProfile}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 cursor-pointer mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {lang === 'my' ? 'အကောင့်စာမျက်နှာသို့ ပြန်သွားမည်' : 'Back to Profile'}
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {t.admin.dashboardTitle}
            </h1>
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              {isFirebaseConfigured ? (
                <>
                  <Cloud className="h-3 w-3" />
                  Spark Firestore
                </>
              ) : (
                <>
                  <HardDrive className="h-3 w-3" />
                  Local Demo
                </>
              )}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {currentUser.displayName} · {currentUser.email}
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="self-start sm:self-center min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap interactive-press"
        >
          <LogOut className="h-4 w-4" />
          {t.admin.logoutBtn}
        </button>
      </div>

      {/* Seed Initial Data Callout (Shown ONLY when DB is empty!) */}
      {isDbEmpty && (
        <div className="rounded-3xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-emerald-950 dark:text-emerald-100 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {lang === 'my' ? 'Database အချက်အလက် မရှိသေးပါ' : 'Your database is empty'}
            </h2>
            <p className="text-xs text-emerald-800 dark:text-emerald-300 max-w-xl">
              {lang === 'my'
                ? 'စတင်အသုံးပြုနိုင်ရန် နမူနာ EV ကားများ၊ ခရီးစဉ်များနှင့် evernewev.app@gmail.com owner အကောင့်ကို တစ်ချက်နှိပ်ပြီး ထည့်သွင်းပါ။'
                : 'Seed initial EV cars, sample trips, and the evernewev.app@gmail.com owner admin doc in one click.'}
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedClick}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-5 py-2 text-sm font-bold text-white cursor-pointer whitespace-nowrap shrink-0 interactive-press"
          >
            {seeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {lang === 'my' ? 'Seed Initial Data' : 'Seed Initial Data'}
          </button>
        </div>
      )}

      {/* Analytics Strip (Today) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.admin.statSeatsSold}</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {analytics.seatsSold}
            <span className="text-sm font-medium text-slate-400 dark:text-slate-500">
              {' '}
              / {analytics.totalSeatCapacity}
            </span>
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.admin.statCharters}</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {analytics.chartersCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.admin.statOccupancy}</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {analytics.occupancyRate}%
          </p>
        </div>
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 p-4">
          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">{t.admin.statRevenue}</p>
          <p className="mt-1 font-mono text-sm sm:text-lg font-extrabold text-emerald-950 dark:text-emerald-100 tabular-nums whitespace-nowrap">
            {formatMmk(analytics.estimatedRevenueMmk)}
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-200/70 dark:bg-slate-800 rounded-2xl overflow-x-auto no-scrollbar">
        {(
          [
            ['bookings', t.admin.tabBookings],
            ['trips', t.admin.tabTrips],
            ['fleet', t.admin.tabFleet],
            ['admins', t.admin.tabAdmins],
            ['data', t.admin.tabData],
          ] as [AdminSubTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`min-h-[40px] px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer interactive-press ${
              subTab === key
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {subTab === 'bookings' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.common.search}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Filter booking type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | BookingType)}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="all">{t.common.all}</option>
                <option value="seat">{t.admin.filterSeat}</option>
                <option value="charter">{t.admin.filterCharter}</option>
              </select>
              <select
                aria-label="Filter booking status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | BookingStatus)}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="all">{t.common.all}</option>
                {BOOKING_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            {filteredBookings.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {t.admin.noBookings}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">{t.ticket.referenceCode}</th>
                      <th className="px-4 py-3">{t.ticket.passenger}</th>
                      <th className="px-4 py-3">{t.ticket.route}</th>
                      <th className="px-4 py-3">{t.ticket.vehicle}</th>
                      <th className="px-4 py-3">{t.ticket.seats}</th>
                      <th className="px-4 py-3 text-right">{t.ticket.total}</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredBookings.map((booking) => {
                      const veh = vehicleMap.get(booking.vehicleId);
                      return (
                        <tr key={booking.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                              {booking.referenceCode}
                            </span>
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
                              {booking.date} · {formatTimeDisplay(booking.time)}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-700 dark:text-slate-300">
                            {veh?.model ?? booking.vehicleId}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {renderSeatLabel(booking)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right font-mono text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                            {formatMmk(booking.totalFareMmk)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <select
                              aria-label={`Status for ${booking.referenceCode}`}
                              value={booking.status}
                              onChange={(e) =>
                                onUpdateBookingStatus(
                                  booking,
                                  e.target.value as BookingStatus
                                )
                              }
                              className={`min-h-[34px] rounded-lg border px-2 text-xs font-bold cursor-pointer ${STATUS_STYLES[booking.status]}`}
                            >
                              {BOOKING_STATUSES.map((st) => (
                                <option key={st} value={st} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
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
            )}
          </div>
        </div>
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
        />
      )}

      {subTab === 'fleet' && (
        <AdminFleetPanel
          vehicles={db.vehicles}
          lang={lang}
          t={t}
          onAddVehicle={onAddVehicle}
          onUpdateVehicle={onUpdateVehicle}
          onRequestDeleteVehicle={(v) => setVehicleToDelete(v)}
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
              <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {lang === 'my' ? 'Admin အကောင့်အသစ် ထည့်သွင်းရန်' : 'Add Admin Account'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'my'
                    ? 'ထည့်သွင်းထားသော အီးမေးလ်ဖြင့် Profile မှ ဝင်ရောက်ပါက Admin Console ကို အလိုအလျောက် မြင်ရပါမည်။'
                    : 'Any user who signs in with an email listed below gets Admin Console access.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <input
                type="email"
                required
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="staff@evernewev.com"
                className="sm:col-span-5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 px-3 text-sm focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50"
              />
              <input
                type="text"
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
                placeholder={lang === 'my' ? 'အမည်' : 'Display name'}
                className="sm:col-span-3 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 px-3 text-sm focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50"
              />
              <select
                value={newAdminRole}
                onChange={(e) => setNewAdminRole(e.target.value as 'admin' | 'owner')}
                className="sm:col-span-2 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100"
              >
                <option value="admin">Admin</option>
                <option value="owner">Owner</option>
              </select>
              <button
                type="submit"
                className="sm:col-span-2 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer interactive-press"
              >
                <Plus className="h-4 w-4" />
                {lang === 'my' ? 'ထည့်မည်' : 'Add'}
              </button>
            </div>

            {adminMsg && (
              <p
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold border ${
                  adminMsg.kind === 'ok'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                    : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/70'
                }`}
              >
                {adminMsg.text}
              </p>
            )}
          </form>

          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {admins.map((admin) => {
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
                              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                              : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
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
          </div>
        </div>
      )}

      {subTab === 'data' && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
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
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 px-4 py-2 text-sm font-bold text-white dark:text-slate-900 cursor-pointer interactive-press"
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
              onClick={() => setResetOpen(true)}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/50 border border-red-200 dark:border-red-800/70 px-4 py-2 text-sm font-bold text-red-700 dark:text-red-300 cursor-pointer interactive-press"
            >
              <RotateCcw className="h-4 w-4" />
              {t.admin.resetDemoBtn}
            </button>
          </div>

          {dataMessage && (
            <p
              className={`rounded-xl px-4 py-2.5 text-xs font-semibold border ${
                dataMessage.kind === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                  : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/70'
              }`}
            >
              {dataMessage.text}
            </p>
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
        onConfirm={() => {
          setResetOpen(false);
          onResetDemo();
        }}
      />

      <ConfirmModal
        open={!!vehicleToDelete}
        destructive
        title={t.admin.deleteVehicleTitle}
        message={`${vehicleToDelete?.model ?? ''} (${vehicleToDelete?.plateNumber ?? ''}) — ${t.admin.deleteVehicleMsg}`}
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        onCancel={() => setVehicleToDelete(null)}
        onConfirm={() => {
          if (vehicleToDelete) onDeleteVehicle(vehicleToDelete.id);
          setVehicleToDelete(null);
        }}
      />
    </div>
  );
};
