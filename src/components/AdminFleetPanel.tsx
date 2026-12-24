import React, { useState } from 'react';
import { ImagePlus, Loader2, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import type { Language, SeatLayoutType, Vehicle } from '../types';
import type { TranslationStrings } from '../i18n/translations';
import { formatMmk } from '../utils/availability';
import { EV_VISUALS, REAL_BZ3X_PHOTO } from '../utils/vehicleVisuals';
import { cloudRepository } from '../services/cloudRepository';
import { VehicleCardImage } from './VehicleCardImage';

interface AdminFleetPanelProps {
  vehicles: Vehicle[];
  lang: Language;
  t: TranslationStrings;
  onAddVehicle: (vehicle: Vehicle) => void;
  onUpdateVehicle: (vehicle: Vehicle) => void;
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
  color: 'Pearl White / Gold',
  features: ['Fast Charge', 'Rear AC', 'USB-C'],
  driverName: '',
  driverPhone: '',
  active: true,
});

export const AdminFleetPanel: React.FC<AdminFleetPanelProps> = ({
  vehicles,
  lang,
  t,
  onAddVehicle,
  onUpdateVehicle,
  onRequestDeleteVehicle,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<Vehicle, 'id'>>(emptyDraft);
  const [featuresText, setFeaturesText] = useState('Fast Charge, Rear AC, USB-C');
  const [formError, setFormError] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const openAdd = () => {
    setEditingId(null);
    const fresh = emptyDraft();
    setDraft(fresh);
    setFeaturesText(fresh.features.join(', '));
    setFormError('');
    setUploadingPhoto(false);
    setModalOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditingId(v.id);
    const { id: _id, ...rest } = v;
    setDraft(rest);
    setFeaturesText(v.features.join(', '));
    setFormError('');
    setUploadingPhoto(false);
    setModalOpen(true);
  };

  const processPhotoFile = async (file: File) => {
    setFormError('');
    if (!file.type.startsWith('image/')) {
      setFormError(
        lang === 'my'
          ? 'ဓာတ်ပုံဖိုင် (JPG, PNG, WebP) သာ ရွေးချယ်ပါ။'
          : 'Please select a valid image file (JPG, PNG, or WebP).'
      );
      return;
    }
    const maxBytes = cloudRepository.isEnabled() ? 5 * 1024 * 1024 : 2 * 1024 * 1024;
    if (file.size > maxBytes) {
      setFormError(
        lang === 'my'
          ? `ဓာတ်ပုံအရွယ်အစား ${cloudRepository.isEnabled() ? '5MB' : '2MB'} ထက် မကျော်ရပါ။`
          : `Please choose an image smaller than ${cloudRepository.isEnabled() ? '5 MB' : '2 MB'}.`
      );
      return;
    }

    setUploadingPhoto(true);
    try {
      const uploadedUrl = await cloudRepository.uploadVehiclePhoto(
        file,
        editingId ?? `new-${Date.now()}`
      );
      setDraft((prev) => ({ ...prev, photoUrl: uploadedUrl }));
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : lang === 'my'
            ? 'ဓာတ်ပုံတင်၍ မရပါ။ ထပ်မံကြိုးစားပါ။'
            : 'Failed to upload vehicle photo. Please try again.'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processPhotoFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processPhotoFile(file);
    }
  };

  const handleSave = (e: React.FormEvent) => {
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

    const vehiclePayload: Vehicle = {
      id: editingId ?? `veh-${Date.now()}`,
      ...draft,
      name: draft.name.trim(),
      model: draft.model.trim(),
      plateNumber: draft.plateNumber.trim(),
      batteryRangeKm: Number(draft.batteryRangeKm) || 400,
      charterPriceMmk: Number(draft.charterPriceMmk) || 180000,
      features: featuresText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };

    if (editingId) {
      onUpdateVehicle(vehiclePayload);
    } else {
      onAddVehicle(vehiclePayload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-base font-extrabold text-[#0B0F17]">
          {t.admin.tabFleet} ({vehicles.length})
        </h2>
        <button
          type="button"
          onClick={openAdd}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#FFD302] hover:bg-[#F2C600] px-3.5 py-2 text-xs sm:text-sm font-extrabold text-[#0B0F17] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          {t.admin.addVehicleBtn}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {vehicles.map((vehicle) => (
          <div
            key={vehicle.id}
            className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden flex flex-col sm:flex-row hover:border-[#0B0F17]/30 transition-colors"
          >
            <div className="sm:w-44 h-36 sm:h-auto bg-white border-b sm:border-b-0 sm:border-r border-slate-100 shrink-0">
              <VehicleCardImage
                src={vehicle.photoUrl}
                alt={vehicle.model}
                className="h-full w-full"
              />
            </div>
            <div className="p-4 flex-1 flex flex-col justify-between gap-3 min-w-0">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 font-medium truncate">
                      {vehicle.name} · {vehicle.plateNumber}
                    </p>
                    <h3 className="font-display text-sm font-extrabold text-[#0B0F17] truncate">
                      {vehicle.model}
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold rounded-md bg-[#FFD302]/25 text-[#0B0F17] px-2 py-0.5 shrink-0">
                    {vehicle.layout}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
                  {vehicle.batteryRangeKm} km · {formatMmk(vehicle.charterPriceMmk)}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 truncate">
                  {vehicle.driverName || '—'} · {vehicle.driverPhone || '—'}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => openEdit(vehicle)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-xs font-bold text-[#0B0F17] cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {t.common.edit}
                </button>
                <button
                  type="button"
                  onClick={() => onRequestDeleteVehicle(vehicle)}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-50 hover:bg-red-100 px-2.5 py-1.5 text-xs font-bold text-[#CD0006] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.common.delete}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add/Edit Vehicle Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B0F17]/65 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-sheet-up sm:animate-panel-in pb-safe">
            <div className="h-1.5 w-full ev-livery-stripe shrink-0" />
            <div className="bg-[#0B0F17] text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold">
                {editingId ? t.common.edit : t.admin.addVehicleBtn}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={t.common.close}
                className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSave}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5"
            >
              {/* Studio Car Photo Uploader */}
              <div className="rounded-2xl bg-[#F6F7F9] border border-slate-200 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0B0F17]">
                    {lang === 'my' ? 'ကားဓာတ်ပုံ (Studio Preview)' : 'Vehicle Photo Preview'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, photoUrl: EV_VISUALS.bz3x }))}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-[#0B0F17] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {lang === 'my' ? 'မူလပုံ' : 'Default visual'}
                  </button>
                </div>

                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`relative block rounded-xl border-2 border-dashed bg-white overflow-hidden cursor-pointer transition-colors ${
                    isDragging
                      ? 'border-[#FFD302] bg-[#FFFBEB]'
                      : 'border-slate-300 hover:border-[#0B0F17]'
                  }`}
                >
                  <div className="aspect-[16/9] w-full">
                    <VehicleCardImage
                      src={draft.photoUrl}
                      alt={draft.model || 'Vehicle preview'}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 bg-[#0B0F17]/80 backdrop-blur-xs text-white px-3 py-2 flex items-center justify-center gap-2 text-xs font-bold">
                    {uploadingPhoto ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FFD302]" />
                        <span>{lang === 'my' ? 'တင်နေသည်...' : 'Uploading photo...'}</span>
                      </>
                    ) : (
                      <>
                        <ImagePlus className="h-3.5 w-3.5 text-[#FFD302]" />
                        <span>
                          {lang === 'my'
                            ? 'ဓာတ်ပုံရွေးရန် နှိပ်ပါ သို့မဟုတ် ဆွဲချပါ'
                            : 'Click or drop car photo to upload'}
                        </span>
                      </>
                    )}
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    disabled={uploadingPhoto}
                    className="hidden"
                  />
                </label>

                <input
                  type="text"
                  aria-label="Photo URL"
                  value={draft.photoUrl.startsWith('data:') ? '' : draft.photoUrl}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      photoUrl: e.target.value || EV_VISUALS.bz3x,
                    }))
                  }
                  placeholder={
                    lang === 'my'
                      ? 'သို့မဟုတ် ဓာတ်ပုံ URL ထည့်ပါ (Optional)'
                      : 'Or paste image URL fallback (optional)'
                  }
                  className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                />
                {cloudRepository.isEnabled() && (
                  <p className="text-[11px] text-slate-500">
                    {lang === 'my'
                      ? 'Firebase Storage သို့ တိုက်ရိုက်သိမ်းဆည်းမည် (5MB အထိ)။'
                      : 'Uploads directly to Firebase Storage (up to 5 MB).'}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="veh-name" className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'my' ? 'ကားအမည် (Fleet Name)' : 'Fleet Name'} *
                  </label>
                  <input
                    id="veh-name"
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                    placeholder="Ever New 05"
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                  />
                </div>
                <div>
                  <label htmlFor="veh-plate" className="block text-xs font-bold text-slate-700 mb-1">
                    {t.common.plate} *
                  </label>
                  <input
                    id="veh-plate"
                    type="text"
                    value={draft.plateNumber}
                    onChange={(e) => setDraft((d) => ({ ...d, plateNumber: e.target.value }))}
                    placeholder="6W-7741 (YGN)"
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="veh-model" className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'my' ? 'မော်ဒယ်' : 'EV Model'} *
                </label>
                <input
                  id="veh-model"
                  type="text"
                  value={draft.model}
                  onChange={(e) => setDraft((d) => ({ ...d, model: e.target.value }))}
                  placeholder="Toyota bZ3X EV SUV"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="veh-layout" className="block text-xs font-bold text-slate-700 mb-1">
                    {t.common.layout}
                  </label>
                  <select
                    id="veh-layout"
                    value={draft.layout}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, layout: e.target.value as SeatLayoutType }))
                    }
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-2.5 focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                  >
                    <option value="5-seater">5-seater</option>
                    <option value="7-seater">7-seater</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="veh-range" className="block text-xs font-bold text-slate-700 mb-1">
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
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 tabular-nums focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                  />
                </div>
                <div>
                  <label htmlFor="veh-charter" className="block text-xs font-bold text-slate-700 mb-1">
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
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 tabular-nums focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="veh-driver" className="block text-xs font-bold text-slate-700 mb-1">
                    {t.common.driver}
                  </label>
                  <input
                    id="veh-driver"
                    type="text"
                    value={draft.driverName}
                    onChange={(e) => setDraft((d) => ({ ...d, driverName: e.target.value }))}
                    placeholder="Ko Tun Tun"
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                  />
                </div>
                <div>
                  <label htmlFor="veh-driver-phone" className="block text-xs font-bold text-slate-700 mb-1">
                    {t.bookSeat.passengerPhone}
                  </label>
                  <input
                    id="veh-driver-phone"
                    type="tel"
                    value={draft.driverPhone}
                    onChange={(e) => setDraft((d) => ({ ...d, driverPhone: e.target.value }))}
                    placeholder="09-xxxxxxxxx"
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 tabular-nums focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="veh-battery-note" className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'my' ? 'ဘက်ထရီမှတ်ချက်' : 'Battery Note'}
                </label>
                <input
                  id="veh-battery-note"
                  type="text"
                  value={draft.batteryNote}
                  onChange={(e) => setDraft((d) => ({ ...d, batteryNote: e.target.value }))}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                />
              </div>

              <div>
                <label htmlFor="veh-features" className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'my' ? 'ဝန်ဆောင်မှုများ (ကော်မာခြား)' : 'Features (comma-separated)'}
                </label>
                <input
                  id="veh-features"
                  type="text"
                  value={featuresText}
                  onChange={(e) => setFeaturesText(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                />
              </div>

              {formError && (
                <p className="text-xs font-semibold text-[#CD0006] bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={uploadingPhoto}
                className="w-full min-h-[46px] rounded-xl bg-[#FFD302] hover:bg-[#F2C600] disabled:opacity-60 text-[#0B0F17] text-sm font-extrabold cursor-pointer transition-colors"
              >
                {t.common.save}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
