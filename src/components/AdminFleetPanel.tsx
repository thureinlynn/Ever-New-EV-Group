import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ImagePlus, Loader2, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import type {
  Booking,
  DriverProfile,
  DriverSource,
  Language,
  SeatLayoutType,
  Trip,
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import { formatMmk, formatTimeDisplay, toLocalDateString } from '../utils/availability';
import { buildFleetDailyAllocation } from '../utils/dispatchOverview';
import {
  compressImageToDataUrl,
  estimateDataUrlBytes,
  formatKb,
  MAX_PHOTO_DATA_URL_BYTES,
} from '../utils/imageCompression';
import { EV_VISUALS, REAL_BZ3X_PHOTO } from '../utils/vehicleVisuals';
import { ADMIN_PAGE_SIZE, paginateItems } from '../utils/pagination';
import { DriverContactButtons } from './DriverContactButtons';
import { TablePagination } from './TablePagination';
import { VehicleCardImage } from './VehicleCardImage';

export interface AdminMutationResult {
  ok: boolean;
  error?: string;
}

interface AdminFleetPanelProps {
  vehicles: Vehicle[];
  drivers?: DriverProfile[];
  trips?: Trip[];
  bookings?: Booking[];
  lang: Language;
  t: TranslationStrings;
  onAddVehicle: (vehicle: Vehicle) => Promise<AdminMutationResult>;
  onUpdateVehicle: (vehicle: Vehicle) => Promise<AdminMutationResult>;
  onRequestDeleteVehicle: (vehicle: Vehicle) => void;
}

const emptyDraft = (): Omit<Vehicle, 'id'> => ({
  name: '',
  model: '',
  plateNumber: '',
  layout: '5-seater',
  batteryRangeKm: 480,
  batteryNote: '60 kWh Blade · Ready',
  charterPriceMmk: 190000,
  photoUrl: REAL_BZ3X_PHOTO,
  photoDataUrl: undefined,
  color: 'Pearl White',
  features: ['Fast Charge', 'Rear AC', 'USB-C'],
  driverName: '',
  driverPhone: '',
  driverViber: '',
  driverSource: 'custom' as DriverSource,
  assignedDriverId: undefined,
  assignedDriverEmail: undefined,
  assignedDriverName: undefined,
  active: true,
});

const INPUT_CLASS =
  'w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 focus:bg-white dark:focus:bg-slate-900 focus:border-[#E5B800] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/40';

export const AdminFleetPanel: React.FC<AdminFleetPanelProps> = ({
  vehicles,
  drivers = [],
  trips = [],
  bookings = [],
  lang,
  t,
  onAddVehicle,
  onUpdateVehicle,
  onRequestDeleteVehicle,
}) => {
  const todayAllocationMap = useMemo(() => {
    const today = toLocalDateString(new Date());
    const list = buildFleetDailyAllocation(vehicles, trips, bookings, today);
    return new Map(list.map((item) => [item.vehicle.id, item]));
  }, [vehicles, trips, bookings]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<Vehicle, 'id'>>(emptyDraft);
  const [featuresText, setFeaturesText] = useState('Fast Charge, Rear AC, USB-C');
  const [formError, setFormError] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [fleetPage, setFleetPage] = useState(1);

  const pagedVehicles = useMemo(
    () => paginateItems(vehicles, fleetPage, ADMIN_PAGE_SIZE),
    [vehicles, fleetPage]
  );

  const openAdd = () => {
    setEditingId(null);
    const fresh = emptyDraft();
    setDraft(fresh);
    setFeaturesText(fresh.features.join(', '));
    setFormError('');
    setCompressing(false);
    setSaving(false);
    setModalOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditingId(v.id);
    const { id: _id, ...rest } = v;
    setDraft(rest);
    setFeaturesText(v.features.join(', '));
    setFormError('');
    setCompressing(false);
    setSaving(false);
    setModalOpen(true);
  };

  const processPhotoFile = async (file: File) => {
    setFormError('');
    setCompressing(true);
    try {
      const { dataUrl } = await compressImageToDataUrl(file, 700, 0.7);
      setDraft((prev) => ({ ...prev, photoUrl: '', photoDataUrl: dataUrl }));
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : lang === 'my'
            ? 'ဓာတ်ပုံ ချုံ့၍ မရပါ။ URL ထည့်သွင်းသုံးကြည့်ပါ။'
            : 'Could not compress photo. Please try a smaller image or paste an image URL.'
      );
    } finally {
      setCompressing(false);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processPhotoFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processPhotoFile(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!draft.name.trim() || !draft.model.trim() || !draft.plateNumber.trim()) {
      setFormError(
        lang === 'my'
          ? 'ကားအမည်၊ မော်ဒယ်နှင့် ကားနံပါတ် ဖြည့်စွက်ပါ။'
          : 'Please enter vehicle name, model, and plate number.'
      );
      return;
    }

    if (
      draft.photoDataUrl &&
      estimateDataUrlBytes(draft.photoDataUrl) > MAX_PHOTO_DATA_URL_BYTES
    ) {
      setFormError('Compressed image exceeds the 250 KB Firestore Spark limit.');
      return;
    }

    const isLinkedAccount = draft.driverSource === 'account' && Boolean(draft.assignedDriverEmail);
    const vehiclePayload: Vehicle = {
      id: editingId ?? `veh-${Date.now()}`,
      ...draft,
      name: draft.name.trim(),
      model: draft.model.trim(),
      plateNumber: draft.plateNumber.trim(),
      photoUrl: draft.photoUrl.trim(),
      batteryRangeKm: Number(draft.batteryRangeKm) || 400,
      charterPriceMmk: Number(draft.charterPriceMmk) || 180000,
      driverSource: isLinkedAccount ? 'account' : 'custom',
      assignedDriverId: isLinkedAccount ? draft.assignedDriverId : undefined,
      assignedDriverEmail: isLinkedAccount ? draft.assignedDriverEmail?.toLowerCase() : undefined,
      assignedDriverName: isLinkedAccount
        ? draft.assignedDriverName || draft.driverName.trim()
        : undefined,
      driverViber: draft.driverViber?.trim() || draft.driverPhone.trim() || undefined,
      features: featuresText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };

    setSaving(true);
    try {
      const res = editingId
        ? await onUpdateVehicle(vehiclePayload)
        : await onAddVehicle(vehiclePayload);
      if (!res.ok) {
        setFormError(
          res.error ??
            (lang === 'my'
              ? 'Firestore သို့ သိမ်းဆည်း၍ မရပါ။ ထပ်မံကြိုးစားပါ။'
              : 'Could not save car to Firestore. Please try again.')
        );
        return;
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const previewSrc = draft.photoUrl || draft.photoDataUrl || '';
  const dataUrlSizeKb = draft.photoDataUrl
    ? formatKb(estimateDataUrlBytes(draft.photoDataUrl))
    : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
          {t.admin.tabFleet} ({vehicles.length})
        </h2>
        <button
          type="button"
          onClick={openAdd}
          className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-4 py-2 text-xs sm:text-sm font-extrabold text-[#1E2538] shadow-sm transition-colors cursor-pointer whitespace-nowrap interactive-press"
        >
          <Plus className="h-4 w-4" />
          {t.admin.addVehicleBtn}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {pagedVehicles.items.map((vehicle) => (
          <div
            key={vehicle.id}
            className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-100 dark:border-slate-800 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.08)] overflow-hidden flex flex-col sm:flex-row hover:border-[#FFCE00] dark:hover:border-[#FFCE00]/60 transition-colors"
          >
            <div className="sm:w-44 h-36 sm:h-auto bg-white dark:bg-slate-800 border-b sm:border-b-0 sm:border-r border-slate-100 dark:border-slate-800 shrink-0">
              <VehicleCardImage
                src={vehicle.photoUrl || vehicle.photoDataUrl || ''}
                alt={vehicle.model}
                fallbackSrc={REAL_BZ3X_PHOTO}
                className="h-full w-full"
              />
            </div>
            <div className="p-4 flex-1 flex flex-col justify-between gap-3 min-w-0">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
                      {vehicle.name} · {vehicle.plateNumber}
                    </p>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                      {vehicle.model}
                    </h3>
                  </div>
                  <span className="text-[11px] font-extrabold rounded-md bg-[#FFD302] text-slate-950 px-2 py-0.5 shrink-0">
                    {vehicle.layout}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  {vehicle.batteryRangeKm} km · {formatMmk(vehicle.charterPriceMmk)}
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {vehicle.driverSource === 'account' && (
                      <span className="mr-1.5 inline-flex items-center rounded bg-[#FFF6CC] dark:bg-yellow-950/50 px-1.5 py-0.5 text-[10px] font-extrabold text-[#1E2538] dark:text-[#FFCE00]">
                        {lang === 'my' ? 'Account' : 'Account'}
                      </span>
                    )}
                    {vehicle.driverName || '—'} · {vehicle.driverPhone || '—'}
                  </p>
                  <DriverContactButtons
                    phone={vehicle.driverPhone}
                    viberNumber={vehicle.driverViber}
                    driverName={vehicle.driverName}
                    lang={lang}
                    compact
                  />
                </div>
                {(() => {
                  const alloc = todayAllocationMap.get(vehicle.id);
                  if (!alloc) return null;
                  const summary =
                    alloc.slots.length === 0
                      ? lang === 'my'
                        ? 'ယနေ့ ကားအား (Seat Trip / Charter နှစ်မျိုးလုံးရ)'
                        : 'Today: Free (Seat Trip or Charter)'
                      : alloc.slots
                          .map((s) =>
                            s.kind === 'seat-trip'
                              ? `${lang === 'my' ? 'ခုံခွဲ' : 'Seat'} ${formatTimeDisplay(s.time)} (${s.bookedSeats}/${s.totalSeats})`
                              : `${lang === 'my' ? 'စင်းလုံး' : 'Charter'} ${formatTimeDisplay(s.time)}`
                          )
                          .join(' · ');
                  return (
                    <p
                      className={`mt-2 inline-flex max-w-full items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-bold truncate ${
                        alloc.mode === 'free'
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                          : alloc.mode === 'charter'
                            ? 'bg-[#1E2538] text-[#FFCE00]'
                            : 'bg-[#FFF6CC] dark:bg-yellow-950/40 text-[#1E2538] dark:text-[#FFCE00]'
                      }`}
                    >
                      <span className="truncate">{summary}</span>
                    </p>
                  );
                })()}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openEdit(vehicle)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer interactive-press"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {t.common.edit}
                </button>
                <button
                  type="button"
                  onClick={() => onRequestDeleteVehicle(vehicle)}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/50 px-2.5 py-1.5 text-xs font-bold text-red-700 dark:text-red-300 cursor-pointer interactive-press"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.common.delete}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-100 dark:border-slate-800 overflow-hidden shadow-xs">
        <TablePagination
          page={pagedVehicles.page}
          totalPages={pagedVehicles.totalPages}
          totalItems={pagedVehicles.totalItems}
          startIndex={pagedVehicles.startIndex}
          endIndex={pagedVehicles.endIndex}
          pageSize={ADMIN_PAGE_SIZE}
          lang={lang}
          onPageChange={setFleetPage}
          className="border-t-0"
        />
      </div>

      {/* Add/Edit Vehicle Modal (portaled to body so transforms never clip it on mobile) */}
      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
        <div
          className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-slate-900/55 dark:bg-slate-950/75 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131B2E] shadow-2xl border border-slate-100 dark:border-slate-800 flex flex-col overflow-hidden animate-sheet-up sm:animate-panel-in pb-safe">
            <div className="h-2 w-full bg-[#FFCE00] shrink-0" />
            <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-5 py-4 flex items-center justify-between shrink-0">
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                {editingId ? t.common.edit : t.admin.addVehicleBtn}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={t.common.close}
                className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSave}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5"
            >
              {/* Spark-plan Car Photo: Paste URL OR Client-Side Compressed Upload */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {lang === 'my' ? 'ကားဓာတ်ပုံ (URL သို့မဟုတ် ဖိုင်ချုံ့တင်)' : 'Car Photo (URL or Compressed Upload)'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        photoUrl: EV_VISUALS.bz3x,
                        photoDataUrl: undefined,
                      }))
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-[#FFD302] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {lang === 'my' ? 'မူလပုံ' : 'Default EV'}
                  </button>
                </div>

                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`relative block rounded-xl border-2 border-dashed bg-white dark:bg-slate-900 overflow-hidden cursor-pointer transition-colors ${
                    isDragging
                      ? 'border-red-500 bg-red-50 dark:bg-red-950/30'
                      : 'border-slate-300 dark:border-slate-600 hover:border-red-500 dark:hover:border-[#FFD302]'
                  }`}
                >
                  <div className="aspect-[16/9] w-full">
                    <VehicleCardImage
                      src={previewSrc}
                      alt={draft.model || 'Vehicle preview'}
                      fallbackSrc={REAL_BZ3X_PHOTO}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 bg-slate-900/80 backdrop-blur-xs text-white px-3 py-2 flex items-center justify-center gap-2 text-xs font-bold">
                    {compressing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FFD302]" />
                        <span>{lang === 'my' ? 'ပုံချုံ့နေသည်...' : 'Compressing image...'}</span>
                      </>
                    ) : (
                      <>
                        <ImagePlus className="h-3.5 w-3.5 text-[#FFD302]" />
                        <span>
                          {lang === 'my'
                            ? 'ဓာတ်ပုံရွေးရန် (အလိုအလျောက် ချုံ့သိမ်းမည်)'
                            : 'Click or drop photo (auto-compressed under 250 KB)'}
                        </span>
                      </>
                    )}
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    disabled={compressing}
                    className="hidden"
                  />
                </label>

                <input
                  type="text"
                  aria-label="Photo URL"
                  value={draft.photoUrl}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      photoUrl: e.target.value,
                      photoDataUrl: e.target.value ? undefined : d.photoDataUrl,
                    }))
                  }
                  placeholder={
                    lang === 'my'
                      ? 'https://... သို့မဟုတ် /assets/... ကားဓာတ်ပုံ URL ထည့်ပါ (Optional)'
                      : 'Or paste HTTPS image URL or /assets/... path (recommended)'
                  }
                  className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 px-2.5 text-xs focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/40"
                />

                {dataUrlSizeKb && (
                  <p className="text-[11px] font-semibold text-amber-800 dark:text-[#FFD302]">
                    {lang === 'my'
                      ? `Firestore Spark အတွက် ချုံ့ပြီးသားပုံ: ${dataUrlSizeKb}`
                      : `Compressed photo ready for Firestore: ${dataUrlSizeKb} (limit 250 KB)`}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="veh-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {lang === 'my' ? 'ကားအမည်' : 'Fleet Name'} *
                  </label>
                  <input
                    id="veh-name"
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                    placeholder="Ever New 05"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="veh-plate" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t.common.plate} *
                  </label>
                  <input
                    id="veh-plate"
                    type="text"
                    value={draft.plateNumber}
                    onChange={(e) => setDraft((d) => ({ ...d, plateNumber: e.target.value }))}
                    placeholder="6W-7741 (YGN)"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="veh-model" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {lang === 'my' ? 'မော်ဒယ်' : 'EV Model'} *
                </label>
                <input
                  id="veh-model"
                  type="text"
                  value={draft.model}
                  onChange={(e) => setDraft((d) => ({ ...d, model: e.target.value }))}
                  placeholder="Toyota bZ3X EV SUV"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="veh-layout" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t.common.layout}
                  </label>
                  <select
                    id="veh-layout"
                    value={draft.layout}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, layout: e.target.value as SeatLayoutType }))
                    }
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-2.5 focus:bg-white dark:focus:bg-slate-900 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100 dark:focus:ring-red-900/40"
                  >
                    <option value="5-seater">5-seater</option>
                    <option value="7-seater">7-seater</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="veh-range" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Range (km)
                  </label>
                  <input
                    id="veh-range"
                    type="number"
                    min={100}
                    max={1200}
                    value={draft.batteryRangeKm}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, batteryRangeKm: Number(e.target.value) }))
                    }
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="veh-charter" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Charter (MMK)
                  </label>
                  <input
                    id="veh-charter"
                    type="number"
                    min={50000}
                    step={5000}
                    value={draft.charterPriceMmk}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, charterPriceMmk: Number(e.target.value) }))
                    }
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>

              {/* Driver Assignment: Linked Driver Account OR Custom Manual Entry */}
              <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#1E2538] dark:text-white">
                    {t.common.driver}
                  </span>
                  <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          driverSource: 'account',
                        }))
                      }
                      className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                        draft.driverSource === 'account'
                          ? 'bg-[#FFCE00] text-[#1E2538] font-extrabold'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {lang === 'my' ? 'Driver Account ချိတ်ဆက်' : 'Driver Account'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          driverSource: 'custom',
                          assignedDriverId: undefined,
                          assignedDriverEmail: undefined,
                          assignedDriverName: undefined,
                        }))
                      }
                      className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                        draft.driverSource !== 'account'
                          ? 'bg-[#1E2538] text-[#FFCE00] font-extrabold'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {lang === 'my' ? 'ကိုယ်တိုင်ရိုက်ထည့်' : 'Custom Entry'}
                    </button>
                  </div>
                </div>

                {draft.driverSource === 'account' && (
                  <div>
                    <label
                      htmlFor="veh-driver-account"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {lang === 'my' ? 'ရှိပြီးသား ယာဉ်မောင်းအကောင့် ရွေးပါ' : 'Select Registered Driver'}
                    </label>
                    <select
                      id="veh-driver-account"
                      value={draft.assignedDriverEmail ?? ''}
                      onChange={(e) => {
                        const selectedEmail = e.target.value;
                        const matched = drivers.find(
                          (dr) => dr.email.toLowerCase() === selectedEmail.toLowerCase()
                        );
                        if (!matched) {
                          setDraft((d) => ({
                            ...d,
                            assignedDriverId: undefined,
                            assignedDriverEmail: undefined,
                            assignedDriverName: undefined,
                          }));
                          return;
                        }
                        setDraft((d) => ({
                          ...d,
                          driverSource: 'account',
                          assignedDriverId: matched.authUid || matched.id,
                          assignedDriverEmail: matched.email.toLowerCase(),
                          assignedDriverName: matched.fullName,
                          driverName: matched.fullName,
                          driverPhone: matched.phone,
                          driverViber: matched.viberNumber,
                        }));
                      }}
                      className={INPUT_CLASS}
                    >
                      <option value="">
                        {drivers.length === 0
                          ? lang === 'my'
                            ? 'ယာဉ်မောင်းအကောင့် မရှိသေးပါ (Drivers Tab တွင် ဖွင့်ပါ)'
                            : 'No driver accounts yet — create in Drivers tab'
                          : lang === 'my'
                            ? '-- ယာဉ်မောင်း ရွေးချယ်ပါ --'
                            : '-- Choose driver account --'}
                      </option>
                      {drivers.map((dr) => (
                        <option key={dr.email} value={dr.email.toLowerCase()}>
                          {dr.fullName} ({dr.phone}) · {dr.active ? 'Active' : 'Suspended'}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label htmlFor="veh-driver" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.common.driver}
                    </label>
                    <input
                      id="veh-driver"
                      type="text"
                      value={draft.driverName}
                      onChange={(e) => setDraft((d) => ({ ...d, driverName: e.target.value }))}
                      placeholder="Ko Tun Tun"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="veh-driver-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {lang === 'my' ? 'ဖုန်းနံပါတ်' : 'Driver Phone'}
                    </label>
                    <input
                      id="veh-driver-phone"
                      type="tel"
                      value={draft.driverPhone}
                      onChange={(e) => setDraft((d) => ({ ...d, driverPhone: e.target.value }))}
                      placeholder="09-xxxxxxxxx"
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="veh-driver-viber" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Viber
                    </label>
                    <input
                      id="veh-driver-viber"
                      type="tel"
                      value={draft.driverViber ?? ''}
                      onChange={(e) => setDraft((d) => ({ ...d, driverViber: e.target.value }))}
                      placeholder="09-xxxxxxxxx"
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="veh-battery-note" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {lang === 'my' ? 'ဘက်ထရီမှတ်ချက်' : 'Battery Note'}
                </label>
                <input
                  id="veh-battery-note"
                  type="text"
                  value={draft.batteryNote}
                  onChange={(e) => setDraft((d) => ({ ...d, batteryNote: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="veh-features" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {lang === 'my' ? 'ဝန်ဆောင်မှုများ (ကော်မာခြား)' : 'Features (comma-separated)'}
                </label>
                <input
                  id="veh-features"
                  type="text"
                  value={featuresText}
                  onChange={(e) => setFeaturesText(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              {formError && (
                <p
                  role="alert"
                  className="text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-xl px-3 py-2"
                >
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={compressing || saving}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FFCE00] hover:bg-[#FFD93B] disabled:opacity-60 text-[#1E2538] text-sm font-extrabold shadow-sm cursor-pointer transition-colors interactive-press"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {saving
                  ? lang === 'my'
                    ? 'သိမ်းဆည်းနေသည်...'
                    : 'Saving...'
                  : t.common.save}
              </button>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
