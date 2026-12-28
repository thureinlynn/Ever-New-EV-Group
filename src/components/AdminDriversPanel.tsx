import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  CarFront,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileBadge2,
  ImagePlus,
  KeyRound,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Booking,
  DriverCashSettlement,
  DriverProfile,
  EmergencyContact,
  Language,
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import { formatMmk } from '../utils/availability';
import {
  computeDriverCashBalance,
  getDriverSettlementsForScope,
  validateCashSettlementInput,
} from '../utils/driverFinance';
import {
  computeLicenseExpiryStatus,
  formatLicenseCountdownBannerText,
  formatTelHref,
  validateDriverInput,
} from '../utils/driverProfile';
import {
  compressImageToDataUrl,
  estimateDataUrlBytes,
  formatKb,
} from '../utils/imageCompression';
import { ADMIN_PAGE_SIZE, paginateItems } from '../utils/pagination';
import { firebaseDatabaseId, firebaseProjectId } from '../services/firebase';
import firestoreRulesText from '../../firestore.rules?raw';
import { DriverContactButtons } from './DriverContactButtons';
import { TablePagination } from './TablePagination';
import type { AdminMutationResult } from './AdminFleetPanel';

interface AdminDriversPanelProps {
  drivers: DriverProfile[];
  vehicles: Vehicle[];
  bookings?: Booking[];
  settlements?: DriverCashSettlement[];
  currentAdminEmail: string;
  lang: Language;
  t: TranslationStrings;
  onSaveDriver: (
    driver: DriverProfile,
    password?: string
  ) => Promise<AdminMutationResult>;
  onDeleteDriver: (email: string) => Promise<AdminMutationResult>;
  onRecordCashSettlement?: (
    settlement: DriverCashSettlement
  ) => Promise<AdminMutationResult>;
  onDeleteCashSettlement?: (id: string) => Promise<AdminMutationResult>;
}

interface DriverFormState {
  email: string;
  password: string;
  fullName: string;
  photoUrl: string;
  photoDataUrl?: string;
  nrc: string;
  licenseNumber: string;
  licenseExpiryDate: string;
  phone: string;
  viberNumber: string;
  address: string;
  notes: string;
  active: boolean;
  hireDate: string;
  bloodGroup: string;
  languageShiftNotes: string;
  bankPayoutRef: string;
  emergencyContacts: EmergencyContact[];
}

const DEFAULT_EXPIRY_DATE = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 2);
  return d.toISOString().slice(0, 10);
};

const emptyFormState = (): DriverFormState => ({
  email: '',
  password: '',
  fullName: '',
  photoUrl: '',
  photoDataUrl: undefined,
  nrc: '',
  licenseNumber: '',
  licenseExpiryDate: DEFAULT_EXPIRY_DATE(),
  phone: '',
  viberNumber: '',
  address: '',
  notes: '',
  active: true,
  hireDate: new Date().toISOString().slice(0, 10),
  bloodGroup: '',
  languageShiftNotes: '',
  bankPayoutRef: '',
  emergencyContacts: [{ name: '', relation: '', phone: '' }],
});

const INPUT_CLASS =
  'w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 px-3 text-sm focus:bg-white dark:focus:bg-slate-900 focus:border-[#E5B800] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/40';

export const AdminDriversPanel: React.FC<AdminDriversPanelProps> = ({
  drivers,
  vehicles,
  bookings = [],
  settlements = [],
  currentAdminEmail,
  lang,
  t,
  onSaveDriver,
  onDeleteDriver,
  onRecordCashSettlement,
  onDeleteCashSettlement,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<DriverProfile | null>(null);
  const [form, setForm] = useState<DriverFormState>(emptyFormState);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [rulesCopied, setRulesCopied] = useState(false);
  const [clearDriver, setClearDriver] = useState<DriverProfile | null>(null);
  const [clearAmount, setClearAmount] = useState('');
  const [clearDate, setClearDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [clearNote, setClearNote] = useState('');
  const [clearError, setClearError] = useState('');
  const [clearing, setClearing] = useState(false);
  const [deletingSettlementId, setDeletingSettlementId] = useState<string | null>(null);

  const firebaseRulesConsoleUrl = firebaseProjectId
    ? `https://console.firebase.google.com/project/${encodeURIComponent(firebaseProjectId)}/firestore/databases/${encodeURIComponent(
        firebaseDatabaseId === '(default)' ? '-default-' : firebaseDatabaseId
      )}/rules`
    : 'https://console.firebase.google.com/';

  const handleCopyRules = async () => {
    try {
      await navigator.clipboard.writeText(firestoreRulesText);
      setRulesCopied(true);
      setTimeout(() => setRulesCopied(false), 2200);
    } catch {
      // Ignore clipboard failures gracefully
    }
  };

  const vehicleById = useMemo(
    () => new Map(vehicles.map((v) => [v.id, v])),
    [vehicles]
  );

  const filteredDrivers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...drivers]
      .filter((d) => {
        if (!q) return true;
        return (
          d.fullName.toLowerCase().includes(q) ||
          d.email.toLowerCase().includes(q) ||
          d.phone.toLowerCase().includes(q) ||
          d.nrc.toLowerCase().includes(q) ||
          d.licenseNumber.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [drivers, searchQuery]);

  const paged = useMemo(
    () => paginateItems(filteredDrivers, page, ADMIN_PAGE_SIZE),
    [filteredDrivers, page]
  );

  const expiringCount = useMemo(
    () =>
      drivers.filter((d) => {
        const exp = computeLicenseExpiryStatus(d.licenseExpiryDate);
        return exp.severity === 'expired' || exp.severity === 'expiring_soon';
      }).length,
    [drivers]
  );

  const openCreateModal = () => {
    setEditingDriver(null);
    setForm(emptyFormState());
    setShowPassword(false);
    setFormError('');
    setPhotoError('');
    setSaving(false);
    setModalOpen(true);
  };

  const openEditModal = (driver: DriverProfile) => {
    setEditingDriver(driver);
    setForm({
      email: driver.email,
      password: '',
      fullName: driver.fullName,
      photoUrl: driver.photoUrl ?? '',
      photoDataUrl: driver.photoDataUrl,
      nrc: driver.nrc,
      licenseNumber: driver.licenseNumber,
      licenseExpiryDate: driver.licenseExpiryDate,
      phone: driver.phone,
      viberNumber: driver.viberNumber,
      address: driver.address,
      notes: driver.notes ?? '',
      active: driver.active,
      hireDate: driver.hireDate ?? '',
      bloodGroup: driver.bloodGroup ?? '',
      languageShiftNotes: driver.languageShiftNotes ?? '',
      bankPayoutRef: driver.bankPayoutRef ?? '',
      emergencyContacts:
        driver.emergencyContacts.length > 0
          ? driver.emergencyContacts.map((c) => ({ ...c }))
          : [{ name: '', relation: '', phone: '' }],
    });
    setShowPassword(false);
    setFormError('');
    setPhotoError('');
    setSaving(false);
    setModalOpen(true);
  };

  const handleAvatarFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError('');
    setCompressingPhoto(true);
    try {
      const { dataUrl } = await compressImageToDataUrl(file, 320, 0.72);
      setForm((f) => ({
        ...f,
        photoDataUrl: dataUrl,
        photoUrl: '',
      }));
    } catch (err) {
      setPhotoError(
        err instanceof Error
          ? err.message
          : lang === 'my'
            ? 'ပုံချုံ့၍ မရပါ။'
            : 'Could not resize image.'
      );
    } finally {
      setCompressingPhoto(false);
    }
  };

  const openClearCashModal = (driver: DriverProfile, owedMmk: number) => {
    setClearDriver(driver);
    setClearAmount(owedMmk > 0 ? String(owedMmk) : '');
    setClearDate(new Date().toISOString().slice(0, 10));
    setClearNote('');
    setClearError('');
    setClearing(false);
  };

  const handleClearCashSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clearDriver || !onRecordCashSettlement) return;
    setClearError('');
    const validated = validateCashSettlementInput({
      amountRaw: clearAmount,
      date: clearDate,
      note: clearNote,
    });
    if (!validated.ok) {
      setClearError(lang === 'my' ? validated.errorMy : validated.errorEn);
      return;
    }

    const settlement: DriverCashSettlement = {
      id: `clr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      driverEmail: clearDriver.email.trim().toLowerCase(),
      driverId: clearDriver.authUid || clearDriver.id,
      driverName: clearDriver.fullName,
      amountMmk: validated.amountMmk,
      date: validated.date,
      note: validated.note,
      recordedBy: currentAdminEmail,
      createdAt: new Date().toISOString(),
    };

    setClearing(true);
    try {
      const res = await onRecordCashSettlement(settlement);
      if (!res.ok) {
        setClearError(
          res.error ??
            (lang === 'my'
              ? 'ငွေရှင်းမှတ်တမ်း သိမ်း၍ မရပါ။'
              : 'Could not record cash clearance.')
        );
        return;
      }
      setClearAmount('');
      setClearNote('');
    } finally {
      setClearing(false);
    }
  };

  const handleDeleteSettlement = async (id: string) => {
    if (!onDeleteCashSettlement) return;
    setDeletingSettlementId(id);
    try {
      await onDeleteCashSettlement(id);
    } finally {
      setDeletingSettlementId(null);
    }
  };

  const updateEmergencyContact = (
    idx: number,
    field: keyof EmergencyContact,
    value: string
  ) => {
    setForm((prev) => ({
      ...prev,
      emergencyContacts: prev.emergencyContacts.map((c, i) =>
        i === idx ? { ...c, [field]: value } : c
      ),
    }));
  };

  const addEmergencyContactRow = () => {
    setForm((prev) => ({
      ...prev,
      emergencyContacts: [
        ...prev.emergencyContacts,
        { name: '', relation: '', phone: '' },
      ],
    }));
  };

  const removeEmergencyContactRow = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      emergencyContacts:
        prev.emergencyContacts.length <= 1
          ? prev.emergencyContacts
          : prev.emergencyContacts.filter((_, i) => i !== idx),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const validated = validateDriverInput({
      isEdit: Boolean(editingDriver),
      email: form.email,
      password: form.password,
      fullName: form.fullName,
      nrc: form.nrc,
      licenseNumber: form.licenseNumber,
      licenseExpiryDate: form.licenseExpiryDate,
      phone: form.phone,
      viberNumber: form.viberNumber,
      address: form.address,
      emergencyContacts: form.emergencyContacts,
    });

    if (!validated.ok) {
      setFormError(lang === 'my' ? validated.errorMy : validated.errorEn);
      return;
    }

    const nowIso = new Date().toISOString();
    const payload: DriverProfile = {
      id: validated.email,
      authUid: editingDriver?.authUid ?? '',
      email: validated.email,
      role: 'driver',
      fullName: validated.fullName,
      photoUrl: form.photoDataUrl ? undefined : form.photoUrl.trim() || undefined,
      photoDataUrl: form.photoDataUrl || undefined,
      nrc: validated.nrc,
      licenseNumber: validated.licenseNumber,
      licenseExpiryDate: validated.licenseExpiryDate,
      phone: validated.phone,
      viberNumber: validated.viberNumber,
      address: validated.address,
      notes: form.notes.trim() || undefined,
      emergencyContacts: validated.emergencyContacts,
      active: form.active,
      hireDate: form.hireDate.trim() || undefined,
      bloodGroup: form.bloodGroup.trim() || undefined,
      languageShiftNotes: form.languageShiftNotes.trim() || undefined,
      bankPayoutRef: form.bankPayoutRef.trim() || undefined,
      assignedVehicleId: editingDriver?.assignedVehicleId,
      addedBy: editingDriver?.addedBy ?? currentAdminEmail,
      createdAt: editingDriver?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    setSaving(true);
    try {
      const res = await onSaveDriver(
        payload,
        editingDriver ? undefined : form.password
      );
      if (!res.ok) {
        setFormError(
          res.error ??
            (lang === 'my'
              ? 'ယာဉ်မောင်းအကောင့် သိမ်းဆည်း၍ မရပါ။'
              : 'Could not save driver account.')
        );
        return;
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (driver: DriverProfile) => {
    setBusyEmail(driver.email);
    try {
      await onSaveDriver({
        ...driver,
        active: !driver.active,
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setBusyEmail(null);
    }
  };

  const handleDelete = async (driver: DriverProfile) => {
    setBusyEmail(driver.email);
    try {
      await onDeleteDriver(driver.email);
    } finally {
      setBusyEmail(null);
    }
  };

  const liveFormExpiry = form.licenseExpiryDate
    ? computeLicenseExpiryStatus(form.licenseExpiryDate)
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base sm:text-lg font-extrabold text-[#1E2538] dark:text-white flex items-center gap-2">
            <span>
              {lang === 'my' ? 'ယာဉ်မောင်း အကောင့်များ' : 'Driver Accounts'} ({drivers.length})
            </span>
            {expiringCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/70 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-3 w-3" />
                {expiringCount}{' '}
                {lang === 'my' ? 'လိုင်စင်သတိပေးချက်' : 'License Alert'}
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'my'
              ? 'ယာဉ်မောင်းများသည် အီးမေးလ်နှင့် စကားဝှက်ဖြင့် ဝင်ရောက်ပါက Driver Portal သို့သာ တိုက်ရိုက်ရောက်ရှိပါမည်။'
              : 'Drivers sign in with their email & password directly into the isolated Driver Dispatch Portal.'}
          </p>
        </div>

        <button
          type="button"
          data-testid="admin-add-driver-btn"
          onClick={openCreateModal}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-4 py-2 text-xs sm:text-sm font-extrabold text-[#1E2538] shadow-xs cursor-pointer whitespace-nowrap interactive-press shrink-0"
        >
          <UserPlus className="h-4 w-4" />
          {lang === 'my' ? 'ယာဉ်မောင်းအသစ် ဖွင့်မည်' : 'Create Driver Account'}
        </button>
      </div>

      {/* Search */}
      <input
        type="search"
        value={searchQuery}
        onChange={(e) => {
          setSearchQuery(e.target.value);
          setPage(1);
        }}
        placeholder={
          lang === 'my'
            ? 'အမည်၊ အီးမေးလ်၊ NRC၊ လိုင်စင် သို့မဟုတ် ဖုန်းနံပါတ်ဖြင့် ရှာရန်...'
            : 'Search driver by name, email, NRC, license, or phone...'
        }
        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 px-3.5 text-sm focus:border-[#E5B800] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/40"
      />

      {filteredDrivers.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center space-y-2">
          <FileBadge2 className="h-9 w-9 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-[#1E2538] dark:text-white">
            {lang === 'my' ? 'ယာဉ်မောင်းအကောင့် မရှိသေးပါ' : 'No driver accounts yet'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {lang === 'my'
              ? 'အပေါ်ရှိ "ယာဉ်မောင်းအသစ် ဖွင့်မည်" ခလုတ်ကို နှိပ်၍ NRC၊ လိုင်စင်သက်တမ်း၊ ဖုန်း/Viber နှင့် အရေးပေါ်ဆက်သွယ်သူများ ထည့်သွင်းပါ။'
              : 'Click "Create Driver Account" to onboard drivers with NRC, license expiry tracking, Viber contact, and emergency contacts.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {paged.items.map((driver) => {
            const expiry = computeLicenseExpiryStatus(driver.licenseExpiryDate);
            const assignedVeh =
              (driver.assignedVehicleId && vehicleById.get(driver.assignedVehicleId)) ||
              vehicles.find(
                (v) =>
                  v.driverSource === 'account' &&
                  (v.assignedDriverEmail?.toLowerCase() === driver.email.toLowerCase() ||
                    v.assignedDriverId === driver.authUid)
              );
            const initials = driver.fullName
              .split(/\s+/)
              .map((p) => p[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();
            const isBusy = busyEmail === driver.email;
            const avatarSrc = driver.photoDataUrl || driver.photoUrl;
            const cashSummary = computeDriverCashBalance(
              bookings,
              settlements,
              driver,
              vehicles
            );

            return (
              <article
                key={driver.email}
                data-testid={`driver-card-${driver.email}`}
                className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200/80 dark:border-slate-800 shadow-[0_10px_28px_-12px_rgba(15,23,42,0.08)] p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {avatarSrc ? (
                      <img
                        src={avatarSrc}
                        alt={driver.fullName}
                        className="h-12 w-12 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="h-12 w-12 rounded-2xl bg-[#1E2538] text-[#FFCE00] font-display font-extrabold text-sm flex items-center justify-center shrink-0">
                        {initials || 'DR'}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-display text-sm sm:text-base font-extrabold text-[#1E2538] dark:text-white truncate">
                          {driver.fullName}
                        </h3>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            driver.active
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {driver.active ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              {lang === 'my' ? 'Active' : 'Active'}
                            </>
                          ) : (
                            <>
                              <UserMinus className="h-3 w-3" />
                              {lang === 'my' ? 'Suspended' : 'Suspended'}
                            </>
                          )}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                        {driver.email}
                      </p>
                    </div>
                  </div>

                  {/* License Expiry Countdown Badge */}
                  <span
                    data-testid="driver-license-countdown"
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-extrabold shrink-0 ${
                      expiry.severity === 'expired'
                        ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                        : expiry.severity === 'expiring_soon'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                    }`}
                  >
                    {expiry.severity === 'expired' ? (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    ) : expiry.severity === 'expiring_soon' ? (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    ) : (
                      <BadgeCheck className="h-3.5 w-3.5" />
                    )}
                    {formatLicenseCountdownBannerText(expiry, lang)}
                  </span>
                </div>

                {/* Key credentials & assignment */}
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/60 p-3 text-xs">
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      NRC
                    </span>
                    <span className="font-mono font-bold text-[#1E2538] dark:text-slate-100">
                      {driver.nrc}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      {lang === 'my' ? 'လိုင်စင်နံပါတ်' : 'License No.'}
                    </span>
                    <span className="font-mono font-bold text-[#1E2538] dark:text-slate-100">
                      {driver.licenseNumber}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      {lang === 'my' ? 'သက်တမ်းကုန်ရက်' : 'License Expiry'}
                    </span>
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                      {driver.licenseExpiryDate}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      {lang === 'my' ? 'တာဝန်ကျ EV ကား' : 'Assigned EV'}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-[#1E2538] dark:text-[#FFCE00] truncate max-w-full">
                      <CarFront className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {assignedVeh
                          ? `${assignedVeh.name} (${assignedVeh.plateNumber})`
                          : lang === 'my'
                            ? 'မသတ်မှတ်ရသေး'
                            : 'Unassigned'}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Address & Phone / Viber Direct Contact Buttons */}
                <div className="space-y-2">
                  <p className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 mt-0.5 shrink-0" />
                    <span>{driver.address}</span>
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                      <span>{driver.phone}</span>
                      {driver.viberNumber && driver.viberNumber !== driver.phone && (
                        <span className="ml-2 text-[#7360F2] dark:text-violet-300">
                          Viber: {driver.viberNumber}
                        </span>
                      )}
                    </div>
                    <DriverContactButtons
                      phone={driver.phone}
                      viberNumber={driver.viberNumber}
                      driverName={driver.fullName}
                      lang={lang}
                      compact
                    />
                  </div>
                </div>

                {/* Emergency Contacts */}
                {driver.emergencyContacts.length > 0 && (
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-700/80 px-3 py-2 text-[11px] space-y-1">
                    <span className="font-bold uppercase tracking-wider text-slate-400 text-[10px]">
                      {lang === 'my' ? 'အရေးပေါ် ဆက်သွယ်ရန်' : 'Emergency Contacts'}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {driver.emergencyContacts.map((ec, i) => {
                        const ecTel = formatTelHref(ec.phone);
                        return (
                          <span
                            key={`${ec.name}-${i}`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-slate-700 dark:text-slate-200"
                          >
                            <span className="font-bold">{ec.name}</span>
                            <span className="text-slate-400">({ec.relation})</span>
                            {ecTel ? (
                              <a
                                href={ecTel}
                                className="font-mono font-bold text-emerald-700 dark:text-emerald-300 hover:underline tabular-nums"
                              >
                                {ec.phone}
                              </a>
                            ) : (
                              <span className="font-mono tabular-nums">{ec.phone}</span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Cash Balance Credit & Company Remittance Summary */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-[#FFFDF4] dark:bg-slate-800/40 p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Wallet className="h-3 w-3 text-[#D97706] dark:text-[#FFCE00]" />
                      {lang === 'my'
                        ? 'ကုမ္ပဏီသို့ ပေးရန်ကျန် Cash လက်ကျန်'
                        : 'Cash Balance Owed to Company'}
                    </span>
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span
                        data-testid={`driver-cash-owed-${driver.email}`}
                        className={`font-mono text-sm font-extrabold tabular-nums ${
                          cashSummary.cashBalanceOwedMmk > 0
                            ? 'text-amber-700 dark:text-[#FFCE00]'
                            : 'text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {cashSummary.cashBalanceOwedMmk > 0
                          ? formatMmk(cashSummary.cashBalanceOwedMmk)
                          : lang === 'my'
                            ? 'ရှင်းပြီး (0 MMK)'
                            : 'All Clear (0 MMK)'}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {lang === 'my' ? 'ကောက်ခံ:' : 'Collected:'}{' '}
                        {formatMmk(cashSummary.cashCollectedMmk)} ·{' '}
                        {lang === 'my' ? 'ရှင်းပြီး:' : 'Cleared:'}{' '}
                        {formatMmk(cashSummary.cashClearedMmk)}
                      </span>
                    </div>
                  </div>
                  {onRecordCashSettlement && (
                    <button
                      type="button"
                      data-testid={`driver-clear-cash-btn-${driver.email}`}
                      onClick={() =>
                        openClearCashModal(driver, cashSummary.cashBalanceOwedMmk)
                      }
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 text-xs font-extrabold text-white shadow-xs cursor-pointer shrink-0 interactive-press"
                    >
                      <Banknote className="h-3.5 w-3.5" />
                      {lang === 'my' ? 'ငွေရှင်းမည်' : 'Clear Cash'}
                    </button>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleActive(driver)}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-3 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {driver.active ? (
                      <>
                        <UserMinus className="h-3.5 w-3.5" />
                        {lang === 'my' ? 'ရပ်နားမည်' : 'Suspend'}
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                        {lang === 'my' ? 'ပြန်ဖွင့်မည်' : 'Activate'}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(driver)}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-[#FFF6CC] dark:bg-yellow-950/50 hover:bg-[#FFCE00]/70 px-3 text-xs font-extrabold text-[#1E2538] dark:text-[#FFCE00] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {t.common.edit}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDelete(driver)}
                    aria-label={`Delete driver ${driver.fullName}`}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/50 px-3 text-xs font-bold text-red-700 dark:text-red-300 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t.common.delete}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {filteredDrivers.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-100 dark:border-slate-800 overflow-hidden shadow-xs">
          <TablePagination
            page={paged.page}
            totalPages={paged.totalPages}
            totalItems={paged.totalItems}
            startIndex={paged.startIndex}
            endIndex={paged.endIndex}
            pageSize={ADMIN_PAGE_SIZE}
            lang={lang}
            onPageChange={setPage}
            className="border-t-0"
          />
        </div>
      )}

      {/* Create / Edit Driver Modal */}
      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-slate-900/55 dark:bg-slate-950/75 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            aria-labelledby="driver-modal-title"
          >
            <div className="w-full max-w-2xl max-h-[92dvh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131B2E] shadow-2xl border border-slate-100 dark:border-slate-800 flex flex-col overflow-hidden animate-sheet-up sm:animate-panel-in pb-safe">
              <div className="h-2 w-full bg-[#FFCE00] shrink-0" />
              <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-5 py-4 flex items-center justify-between shrink-0">
                <h3
                  id="driver-modal-title"
                  className="font-display text-base font-extrabold text-[#1E2538] dark:text-white"
                >
                  {editingDriver
                    ? lang === 'my'
                      ? 'ယာဉ်မောင်းအချက်အလက် ပြင်ဆင်ရန်'
                      : 'Edit Driver Profile'
                    : lang === 'my'
                      ? 'ယာဉ်မောင်းအကောင့်အသစ် ဖန်တီးရန်'
                      : 'Create Driver Account'}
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
                onSubmit={(e) => void handleSubmit(e)}
                className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
              >
                {/* Credentials */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="drv-email"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {lang === 'my' ? 'ယာဉ်မောင်း အီးမေးလ်' : 'Driver Login Email'} *
                    </label>
                    <input
                      id="drv-email"
                      type="email"
                      required
                      disabled={Boolean(editingDriver)}
                      value={form.email}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, email: e.target.value }))
                      }
                      placeholder="driver@evernewev.com"
                      className={`${INPUT_CLASS} disabled:opacity-60`}
                    />
                  </div>

                  {!editingDriver ? (
                    <div>
                      <label
                        htmlFor="drv-password"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                      >
                        {lang === 'my' ? 'ဝင်ရောက်မည့် စကားဝှက်' : 'Login Password'} *
                      </label>
                      <div className="relative">
                        <KeyRound className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="drv-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={form.password}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, password: e.target.value }))
                          }
                          placeholder={
                            lang === 'my' ? 'အနည်းဆုံး ၆ လုံး' : 'Min 6 characters'
                          }
                          className={`${INPUT_CLASS} pl-8 pr-9`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-end">
                      <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 min-h-[42px] w-full cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.active}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, active: e.target.checked }))
                          }
                          className="h-4 w-4 accent-[#FFCE00]"
                        />
                        <span className="text-xs font-bold text-[#1E2538] dark:text-slate-100">
                          {lang === 'my' ? 'အကောင့် ဖွင့်ထားသည် (Active)' : 'Account Active'}
                        </span>
                      </label>
                    </div>
                  )}
                </div>

                {/* Personal Info & Resized Driver Profile Photo (Spark Plan Firestore safe) */}
                <div className="space-y-3">
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 flex flex-col sm:flex-row sm:items-center gap-3.5">
                    <div className="relative h-16 w-16 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-[#1E2538] text-[#FFCE00] flex items-center justify-center shrink-0">
                      {form.photoDataUrl || form.photoUrl ? (
                        <img
                          src={form.photoDataUrl || form.photoUrl}
                          alt={form.fullName || 'Driver avatar preview'}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="font-display font-extrabold text-base">
                          {(form.fullName || 'DR').slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      {compressingPhoto && (
                        <div className="absolute inset-0 bg-slate-900/70 flex items-center justify-center">
                          <Loader2 className="h-5 w-5 animate-spin text-[#FFCE00]" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-[#1E2538] hover:bg-slate-800 px-3 text-xs font-extrabold text-[#FFCE00] cursor-pointer">
                          <ImagePlus className="h-3.5 w-3.5" />
                          {lang === 'my' ? 'ပရိုဖိုင်ပုံ ရွေးတင်မည်' : 'Upload Photo'}
                          <input
                            type="file"
                            accept="image/*"
                            data-testid="driver-photo-upload-input"
                            onChange={(e) => void handleAvatarFileSelect(e)}
                            disabled={compressingPhoto}
                            className="hidden"
                          />
                        </label>
                        {(form.photoDataUrl || form.photoUrl) && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                photoDataUrl: undefined,
                                photoUrl: '',
                              }))
                            }
                            className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-red-50 dark:bg-red-950/50 hover:bg-red-100 px-2.5 text-xs font-bold text-red-700 dark:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {lang === 'my' ? 'ဖယ်ရှား' : 'Remove'}
                          </button>
                        )}
                        {form.photoDataUrl && (
                          <span
                            data-testid="driver-photo-size-badge"
                            className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums"
                          >
                            {lang === 'my' ? 'ချုံ့ပြီးသား:' : 'Resized:'}{' '}
                            {formatKb(estimateDataUrlBytes(form.photoDataUrl))}
                          </span>
                        )}
                      </div>
                      <input
                        id="drv-photo"
                        type="text"
                        value={form.photoUrl}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            photoUrl: e.target.value,
                            photoDataUrl: e.target.value ? undefined : f.photoDataUrl,
                          }))
                        }
                        placeholder={
                          lang === 'my'
                            ? 'သို့မဟုတ် ပုံ URL ထည့်ပါ (Optional)'
                            : 'Or paste image URL (auto-resized under 320px when uploaded)'
                        }
                        className="w-full min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 px-2.5 text-xs focus:border-[#E5B800] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/40"
                      />
                      {photoError && (
                        <p className="text-[11px] font-bold text-red-600 dark:text-red-300">
                          {photoError}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="drv-fullname"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {lang === 'my' ? 'အမည်အပြည့်အစုံ' : 'Full Name'} *
                    </label>
                    <input
                      id="drv-fullname"
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, fullName: e.target.value }))
                      }
                      placeholder="U Kyaw Zin Htet"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                {/* NRC & License */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="drv-nrc"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {lang === 'my' ? 'မှတ်ပုံတင် (NRC)' : 'NRC / National ID'} *
                    </label>
                    <input
                      id="drv-nrc"
                      type="text"
                      required
                      value={form.nrc}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, nrc: e.target.value }))
                      }
                      placeholder="12/TaMaNa(N)145210"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="drv-license"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {lang === 'my' ? 'လိုင်စင်နံပါတ်' : 'License Number'} *
                    </label>
                    <input
                      id="drv-license"
                      type="text"
                      required
                      value={form.licenseNumber}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, licenseNumber: e.target.value }))
                      }
                      placeholder="B/45129/YGN"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="drv-license-expiry"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {lang === 'my' ? 'လိုင်စင်သက်တမ်းကုန်ရက်' : 'License Expiry Date'} *
                    </label>
                    <input
                      id="drv-license-expiry"
                      type="date"
                      required
                      value={form.licenseExpiryDate}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, licenseExpiryDate: e.target.value }))
                      }
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                </div>

                {liveFormExpiry && (
                  <p
                    className={`rounded-xl px-3 py-2 text-xs font-bold flex items-center gap-1.5 ${
                      liveFormExpiry.severity === 'expired'
                        ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                        : liveFormExpiry.severity === 'expiring_soon'
                          ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                          : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    <BadgeCheck className="h-4 w-4 shrink-0" />
                    <span>
                      {lang === 'my' ? 'လိုင်စင်သက်တမ်း:' : 'License Countdown:'}{' '}
                      {formatLicenseCountdownBannerText(liveFormExpiry, lang)}
                    </span>
                  </p>
                )}

                {/* Phone & Viber */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="drv-phone"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {lang === 'my' ? 'ဖုန်းနံပါတ်' : 'Primary Phone'} *
                    </label>
                    <input
                      id="drv-phone"
                      type="tel"
                      required
                      value={form.phone}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, phone: e.target.value }))
                      }
                      placeholder="09-42100-4821"
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="drv-viber"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {lang === 'my' ? 'Viber နံပါတ်' : 'Viber Number'} *
                    </label>
                    <input
                      id="drv-viber"
                      type="tel"
                      required
                      value={form.viberNumber}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, viberNumber: e.target.value }))
                      }
                      placeholder="09-42100-4821"
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                </div>

                {/* Address */}
                <div>
                  <label
                    htmlFor="drv-address"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {lang === 'my' ? 'နေရပ်လိပ်စာ' : 'Residential Address'} *
                  </label>
                  <input
                    id="drv-address"
                    type="text"
                    required
                    value={form.address}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, address: e.target.value }))
                    }
                    placeholder="No. 45, Bayintnaung Road, Taungoo"
                    className={INPUT_CLASS}
                  />
                </div>

                {/* Emergency Contacts */}
                <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#1E2538] dark:text-white">
                      {lang === 'my' ? 'အရေးပေါ် ဆက်သွယ်ရမည့်သူများ' : 'Emergency Contacts'} *
                    </span>
                    <button
                      type="button"
                      onClick={addEmergencyContactRow}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#FFCE00] hover:bg-[#FFD93B] px-2.5 py-1 text-[11px] font-extrabold text-[#1E2538] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      {lang === 'my' ? 'ထပ်ထည့်ရန်' : 'Add Contact'}
                    </button>
                  </div>

                  <div className="space-y-2">
                    {form.emergencyContacts.map((ec, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <input
                          type="text"
                          aria-label={`Emergency contact name ${idx + 1}`}
                          value={ec.name}
                          onChange={(e) =>
                            updateEmergencyContact(idx, 'name', e.target.value)
                          }
                          placeholder={lang === 'my' ? 'အမည်' : 'Contact Name'}
                          className={`${INPUT_CLASS} sm:col-span-4`}
                        />
                        <input
                          type="text"
                          aria-label={`Emergency contact relation ${idx + 1}`}
                          value={ec.relation}
                          onChange={(e) =>
                            updateEmergencyContact(idx, 'relation', e.target.value)
                          }
                          placeholder={lang === 'my' ? 'တော်စပ်ပုံ (ဥပမာ-ဇနီး)' : 'Relation (e.g. Spouse)'}
                          className={`${INPUT_CLASS} sm:col-span-3`}
                        />
                        <input
                          type="tel"
                          aria-label={`Emergency contact phone ${idx + 1}`}
                          value={ec.phone}
                          onChange={(e) =>
                            updateEmergencyContact(idx, 'phone', e.target.value)
                          }
                          placeholder="09-xxxxxxxxx"
                          className={`${INPUT_CLASS} sm:col-span-4 tabular-nums`}
                        />
                        <button
                          type="button"
                          onClick={() => removeEmergencyContactRow(idx)}
                          disabled={form.emergencyContacts.length <= 1}
                          aria-label={`Remove emergency contact ${idx + 1}`}
                          className="sm:col-span-1 h-9 w-9 rounded-lg flex items-center justify-center text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Optional Operational Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="drv-hire"
                      className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1"
                    >
                      {lang === 'my' ? 'အလုပ်စဝင်သည့်ရက် (Optional)' : 'Hire Date (Optional)'}
                    </label>
                    <input
                      id="drv-hire"
                      type="date"
                      value={form.hireDate}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, hireDate: e.target.value }))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="drv-blood"
                      className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1"
                    >
                      {lang === 'my' ? 'သွေးအမျိုးအစား (Optional)' : 'Blood Group (Optional)'}
                    </label>
                    <input
                      id="drv-blood"
                      type="text"
                      value={form.bloodGroup}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, bloodGroup: e.target.value }))
                      }
                      placeholder="O+, B+, AB+"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="drv-shift"
                      className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1"
                    >
                      {lang === 'my' ? 'ဘာသာစကား / အဆိုင်းမှတ်ချက်' : 'Language / Shift Notes'}
                    </label>
                    <input
                      id="drv-shift"
                      type="text"
                      value={form.languageShiftNotes}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, languageShiftNotes: e.target.value }))
                      }
                      placeholder="Myanmar + English · Morning Expressway"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="drv-bank"
                      className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1"
                    >
                      {lang === 'my' ? 'ဘဏ် / လစာလွှဲအကောင့် (Optional)' : 'Bank / Payout Ref (Optional)'}
                    </label>
                    <input
                      id="drv-bank"
                      type="text"
                      value={form.bankPayoutRef}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, bankPayoutRef: e.target.value }))
                      }
                      placeholder="KBZ / Wave Account Ref"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="drv-notes"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1"
                  >
                    {lang === 'my' ? 'မှတ်ချက် (Optional)' : 'Admin Notes (Optional)'}
                  </label>
                  <textarea
                    id="drv-notes"
                    rows={2}
                    value={form.notes}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, notes: e.target.value }))
                    }
                    placeholder={
                      lang === 'my'
                        ? 'ယာဉ်မောင်းဆိုင်ရာ မှတ်ချက်...'
                        : 'Operational notes...'
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm focus:bg-white dark:focus:bg-slate-900 focus:border-[#E5B800] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/40"
                  />
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="space-y-2.5 text-xs font-bold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-xl px-3.5 py-3"
                  >
                    <p>{formError}</p>
                    {(formError.toLowerCase().includes('permission') ||
                      formError.toLowerCase().includes('firestore.rules')) && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyRules()}
                          className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                        >
                          {rulesCopied ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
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
                          className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border border-red-300 dark:border-red-700 text-red-700 dark:text-red-200 px-3 py-1.5 text-[11px] font-bold hover:bg-red-100/60 dark:hover:bg-red-900/40"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          {lang === 'my' ? 'Firebase Rules ဖွင့်မည်' : 'Open Firebase Rules'}
                        </a>
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  data-testid="driver-form-submit"
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FFCE00] hover:bg-[#FFD93B] disabled:opacity-60 text-[#1E2538] text-sm font-extrabold shadow-sm cursor-pointer transition-colors interactive-press"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {saving
                    ? lang === 'my'
                      ? 'သိမ်းဆည်းနေသည်...'
                      : 'Saving...'
                    : editingDriver
                      ? t.common.save
                      : lang === 'my'
                        ? 'ယာဉ်မောင်းအကောင့် ဖန်တီးမည်'
                        : 'Create Driver Account'}
                </button>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Per-Driver Cash Balance Clearance Modal */}
      {clearDriver &&
        typeof document !== 'undefined' &&
        (() => {
          const modalSummary = computeDriverCashBalance(
            bookings,
            settlements,
            clearDriver,
            vehicles
          );
          const driverHistory = getDriverSettlementsForScope(
            settlements,
            clearDriver
          );
          return createPortal(
            <div
              className="fixed inset-0 z-[76] flex items-end sm:items-center justify-center bg-slate-900/55 dark:bg-slate-950/75 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
              role="dialog"
              aria-modal="true"
              aria-labelledby="clear-cash-modal-title"
            >
              <div className="w-full max-w-lg max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131B2E] shadow-2xl border border-slate-100 dark:border-slate-800 flex flex-col overflow-hidden animate-sheet-up sm:animate-panel-in pb-safe">
                <div className="h-2 w-full bg-emerald-600 shrink-0" />
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
                  <div>
                    <h3
                      id="clear-cash-modal-title"
                      className="font-display text-base font-extrabold text-[#1E2538] dark:text-white"
                    >
                      {lang === 'my'
                        ? 'ယာဉ်မောင်း Cash ငွေလက်ကျန် ရှင်းမည်'
                        : 'Clear Driver Cash Balance'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {clearDriver.fullName} · {clearDriver.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setClearDriver(null)}
                    aria-label={t.common.close}
                    className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800 p-2.5">
                      <span className="block text-[10px] font-bold uppercase text-slate-400">
                        {lang === 'my' ? 'ကောက်ခံ' : 'Collected'}
                      </span>
                      <span className="font-mono text-xs font-extrabold text-[#1E2538] dark:text-white tabular-nums">
                        {formatMmk(modalSummary.cashCollectedMmk)}
                      </span>
                    </div>
                    <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 p-2.5">
                      <span className="block text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                        {lang === 'my' ? 'ရှင်းပြီး' : 'Cleared'}
                      </span>
                      <span className="font-mono text-xs font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {formatMmk(modalSummary.cashClearedMmk)}
                      </span>
                    </div>
                    <div className="rounded-2xl bg-[#FFF6CC] dark:bg-yellow-950/40 p-2.5">
                      <span className="block text-[10px] font-bold uppercase text-amber-800 dark:text-[#FFCE00]">
                        {lang === 'my' ? 'ပေးရန်ကျန်' : 'Owed'}
                      </span>
                      <span className="font-mono text-xs font-extrabold text-amber-900 dark:text-[#FFCE00] tabular-nums">
                        {formatMmk(modalSummary.cashBalanceOwedMmk)}
                      </span>
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => void handleClearCashSubmit(e)}
                    className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label
                            htmlFor="clr-amount"
                            className="text-xs font-bold text-slate-700 dark:text-slate-300"
                          >
                            {lang === 'my' ? 'ရှင်းမည့်ပမာဏ (MMK)' : 'Clearance Amount (MMK)'}
                          </label>
                          {modalSummary.cashBalanceOwedMmk > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setClearAmount(String(modalSummary.cashBalanceOwedMmk))
                              }
                              className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                            >
                              {lang === 'my' ? 'အပြည့်' : 'Full'}
                            </button>
                          )}
                        </div>
                        <input
                          id="clr-amount"
                          data-testid="clear-cash-amount-input"
                          type="number"
                          min={1}
                          step={1}
                          required
                          value={clearAmount}
                          onChange={(e) => setClearAmount(e.target.value)}
                          placeholder={
                            modalSummary.cashBalanceOwedMmk > 0
                              ? String(modalSummary.cashBalanceOwedMmk)
                              : '0'
                          }
                          className={`${INPUT_CLASS} font-mono tabular-nums`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="clr-date"
                          className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          {lang === 'my' ? 'ရက်စွဲ' : 'Date'}
                        </label>
                        <input
                          id="clr-date"
                          type="date"
                          required
                          value={clearDate}
                          onChange={(e) => setClearDate(e.target.value)}
                          className={`${INPUT_CLASS} tabular-nums`}
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="clr-note"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                      >
                        {lang === 'my' ? 'မှတ်ချက် (Optional)' : 'Note / Receipt Ref (Optional)'}
                      </label>
                      <input
                        id="clr-note"
                        data-testid="clear-cash-note-input"
                        type="text"
                        maxLength={200}
                        value={clearNote}
                        onChange={(e) => setClearNote(e.target.value)}
                        placeholder={
                          lang === 'my'
                            ? 'ဥပမာ - တောင်ငူဂိတ်တွင် လက်ခံပြီး'
                            : 'e.g., Handed over at Taungoo gate'
                        }
                        className={INPUT_CLASS}
                      />
                    </div>

                    {clearError && (
                      <p
                        role="alert"
                        className="text-xs font-bold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl px-3 py-2"
                      >
                        {clearError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={clearing}
                      data-testid="clear-cash-submit-btn"
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-extrabold cursor-pointer interactive-press"
                    >
                      {clearing ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Banknote className="h-4 w-4" />
                      )}
                      {lang === 'my'
                        ? 'ငွေလက်ခံရှင်းလင်းပြီးကြောင်း မှတ်မည်'
                        : 'Record Cash Clearance'}
                    </button>
                  </form>

                  {/* Recent Clearance History */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {lang === 'my'
                        ? 'ငွေရှင်းမှတ်တမ်းများ'
                        : 'Clearance History'}{' '}
                      ({driverHistory.length})
                    </h4>
                    {driverHistory.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center rounded-xl bg-slate-50 dark:bg-slate-800/50">
                        {lang === 'my'
                          ? 'ငွေရှင်းမှတ်တမ်း မရှိသေးပါ။'
                          : 'No cash clearance entries recorded yet.'}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {driverHistory.map((item) => (
                          <div
                            key={item.id}
                            className="rounded-xl bg-[#F5F6FA] dark:bg-slate-800/70 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-mono font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                                -{formatMmk(item.amountMmk)}
                              </span>
                              <span className="ml-2 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                {item.date}
                              </span>
                              {item.note && (
                                <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                                  {item.note}
                                </p>
                              )}
                            </div>
                            {onDeleteCashSettlement && (
                              <button
                                type="button"
                                disabled={deletingSettlementId === item.id}
                                onClick={() => void handleDeleteSettlement(item.id)}
                                aria-label="Delete clearance entry"
                                className="h-8 w-8 rounded-lg flex items-center justify-center text-red-600 hover:bg-red-100 dark:hover:bg-red-950/60 cursor-pointer shrink-0"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>,
            document.body
          );
        })()}
    </div>
  );
};
