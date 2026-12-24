import React, { useMemo, useRef, useState } from 'react';
import {
  Cloud,
  Database,
  Download,
  HardDrive,
  LogOut,
  RotateCcw,
  Search,
  Upload,
} from 'lucide-react';
import type {
  AdminSession,
  AppDatabase,
  Booking,
  BookingStatus,
  BookingType,
  Language,
  Trip,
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
import { isFirebaseConfigured } from '../services/firebase';

type AdminSubTab = 'bookings' | 'trips' | 'fleet' | 'data';

const BOOKING_STATUSES: BookingStatus[] = [
  'Pending',
  'Confirmed',
  'Picked Up',
  'Completed',
  'Cancelled',
];

const STATUS_STYLES: Record<BookingStatus, string> = {
  Pending: 'bg-[#FFFBEB] text-[#92400E] border-[#FFD302]',
  Confirmed: 'bg-[#0B0F17] text-[#FFD302] border-[#0B0F17]',
  'Picked Up': 'bg-sky-50 text-sky-900 border-sky-200',
  Completed: 'bg-slate-100 text-slate-700 border-slate-200',
  Cancelled: 'bg-red-50 text-[#CD0006] border-red-200',
};

interface AdminDashboardViewProps {
  session: AdminSession;
  db: AppDatabase;
  lang: Language;
  t: TranslationStrings;
  onLogout: () => void;
  onUpdateBookingStatus: (bookingId: string, status: BookingStatus) => void;
  onAddVehicle: (vehicle: Vehicle) => void;
  onUpdateVehicle: (vehicle: Vehicle) => void;
  onDeleteVehicle: (vehicleId: string) => void;
  onPublishTrip: (trip: Trip) => void;
  onDeleteTrip: (tripId: string) => void;
  onReplaceDatabase: (next: AppDatabase) => void;
  onResetDemo: () => void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  session,
  db,
  lang,
  t,
  onLogout,
  onUpdateBookingStatus,
  onAddVehicle,
  onUpdateVehicle,
  onDeleteVehicle,
  onPublishTrip,
  onDeleteTrip,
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
  const fileInputRef = useRef<HTMLInputElement>(null);

  const today = toLocalDateString(new Date());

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
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-[#0B0F17] text-white overflow-hidden shadow-md">
        <div className="h-1.5 w-full ev-livery-stripe" />
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-extrabold tracking-tight">
                {t.admin.dashboardTitle}
              </h1>
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-[#FFD302]">
                {isFirebaseConfigured ? (
                  <>
                    <Cloud className="h-3 w-3" />
                    Firebase Cloud
                  </>
                ) : (
                  <>
                    <HardDrive className="h-3 w-3" />
                    Local Demo
                  </>
                )}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1">
              {session.displayName} · {session.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="self-start sm:self-auto min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
          >
            <LogOut className="h-4 w-4 text-[#FFD302]" />
            {t.admin.logoutBtn}
          </button>
        </div>
      </div>

      {/* Analytics Strip (Today) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs font-semibold text-slate-500">
            {t.admin.statSeatsSold}
          </p>
          <p className="mt-1.5 font-display text-2xl font-extrabold text-[#0B0F17] tabular-nums">
            {analytics.seatsSold}
            <span className="text-sm font-medium text-slate-400">
              {' '}
              / {analytics.totalSeatCapacity}
            </span>
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs font-semibold text-slate-500">
            {t.admin.statCharters}
          </p>
          <p className="mt-1.5 font-display text-2xl font-extrabold text-[#0B0F17] tabular-nums">
            {analytics.chartersCount}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs font-semibold text-slate-500">
            {t.admin.statOccupancy}
          </p>
          <p className="mt-1.5 font-display text-2xl font-extrabold text-[#CD0006] tabular-nums">
            {analytics.occupancyRate}%
          </p>
        </div>

        <div className="rounded-2xl bg-[#FFFBEB] border border-[#FFD302]/70 p-4">
          <p className="text-xs font-semibold text-slate-700">
            {t.admin.statRevenue}
          </p>
          <p className="mt-1.5 font-mono text-sm sm:text-lg lg:text-xl font-extrabold text-[#0B0F17] tabular-nums whitespace-nowrap">
            {formatMmk(analytics.estimatedRevenueMmk)}
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-200/75 rounded-2xl overflow-x-auto no-scrollbar">
        {(
          [
            ['bookings', t.admin.tabBookings],
            ['trips', t.admin.tabTrips],
            ['fleet', t.admin.tabFleet],
            ['data', t.admin.tabData],
          ] as [AdminSubTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`min-h-[40px] px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              subTab === key
                ? 'bg-[#0B0F17] text-[#FFD302] shadow-xs'
                : 'text-slate-600 hover:text-[#0B0F17]'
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
                className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Filter booking type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | BookingType)}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0B0F17]"
              >
                <option value="all">{t.common.all}</option>
                <option value="seat">{t.admin.filterSeat}</option>
                <option value="charter">{t.admin.filterCharter}</option>
              </select>

              <select
                aria-label="Filter booking status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | BookingStatus)}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0B0F17]"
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

          <div className="rounded-3xl bg-white border border-slate-200/90 overflow-hidden">
            {filteredBookings.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                {t.admin.noBookings}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-bold text-slate-600">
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
                  <tbody className="divide-y divide-slate-100">
                    {filteredBookings.map((booking) => {
                      const veh = vehicleMap.get(booking.vehicleId);
                      return (
                        <tr key={booking.id} className="hover:bg-[#F6F7F9]/70">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-mono text-xs font-extrabold text-[#0B0F17]">
                              {booking.referenceCode}
                            </span>
                            <span className="block text-[11px] text-slate-500">
                              {booking.type === 'charter' ? t.admin.filterCharter : t.admin.filterSeat}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-bold text-[#0B0F17] block">
                              {booking.passengerName}
                            </span>
                            <span className="text-xs text-slate-500 tabular-nums">
                              {booking.passengerPhone} · {booking.paymentMethod}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="text-slate-800 block">
                              {getRouteLabel(booking.route, lang)}
                            </span>
                            <span className="text-xs text-slate-500 tabular-nums">
                              {booking.date} · {formatTimeDisplay(booking.time)}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-700">
                            {veh?.model ?? booking.vehicleId}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-mono text-xs font-bold text-[#0B0F17]">
                            {renderSeatLabel(booking)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right font-mono text-xs font-extrabold text-[#0B0F17] tabular-nums">
                            {formatMmk(booking.totalFareMmk)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <select
                              aria-label={`Status for ${booking.referenceCode}`}
                              value={booking.status}
                              onChange={(e) =>
                                onUpdateBookingStatus(
                                  booking.id,
                                  e.target.value as BookingStatus
                                )
                              }
                              className={`min-h-[34px] rounded-lg border px-2 text-xs font-bold cursor-pointer ${STATUS_STYLES[booking.status]}`}
                            >
                              {BOOKING_STATUSES.map((st) => (
                                <option key={st} value={st}>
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

      {subTab === 'data' && (
        <div className="rounded-3xl bg-white border border-slate-200/90 p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#0B0F17] text-[#FFD302] flex items-center justify-center shrink-0">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#0B0F17]">
                {t.admin.tabData}
              </h2>
              <p className="mt-1 text-sm text-slate-600 leading-relaxed max-w-2xl">
                {t.admin.dataPortabilityDesc}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#F6F7F9] border border-slate-200 p-4 text-xs text-slate-700 leading-relaxed flex items-start gap-2.5">
            {isFirebaseConfigured ? (
              <Cloud className="h-4 w-4 text-[#0B0F17] shrink-0 mt-0.5" />
            ) : (
              <HardDrive className="h-4 w-4 text-[#CD0006] shrink-0 mt-0.5" />
            )}
            <span>
              {isFirebaseConfigured
                ? lang === 'my'
                  ? 'Firebase Cloud ချိတ်ဆက်ထားပြီးဖြစ်သည်။ ကား၊ ခရီးစဉ်နှင့် ဘွတ်ကင်များကို Cloud Firestore တွင် သိမ်းဆည်းပါသည်။'
                  : 'Connected to Firebase Cloud. Vehicles, trips, and bookings sync to Firestore and photos upload to Firebase Storage.'
                : lang === 'my'
                  ? 'လက်ရှိ Local Demo Mode ဖြင့် အလုပ်လုပ်နေပါသည်။ Netlify တွင် VITE_FIREBASE_* environment variables ထည့်သွင်းပြီး Firebase ချိတ်ဆက်နိုင်ပါသည်။'
                  : 'Running in Local Demo Mode. Add your VITE_FIREBASE_* environment variables in Netlify to activate Firebase Auth, Firestore, and Storage.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0B0F17] hover:bg-slate-800 px-4 py-2 text-sm font-bold text-[#FFD302] cursor-pointer"
            >
              <Download className="h-4 w-4" />
              {t.admin.exportJsonBtn}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-bold text-[#0B0F17] cursor-pointer"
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
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 px-4 py-2 text-sm font-bold text-[#CD0006] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              {t.admin.resetDemoBtn}
            </button>
          </div>

          {dataMessage && (
            <p
              className={`rounded-xl px-4 py-2.5 text-xs font-semibold border ${
                dataMessage.kind === 'ok'
                  ? 'bg-[#FFFBEB] text-[#0B0F17] border-[#FFD302]'
                  : 'bg-red-50 text-[#CD0006] border-red-200'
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
