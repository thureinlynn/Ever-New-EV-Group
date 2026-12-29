import React from 'react';
import {
  Bell,
  Check,
  LocateFixed,
  MapPin,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { CityId, Language } from '../types';
import type { BrowserPermissionState } from '../utils/permissions';
import type { NearestCityDetection } from '../hooks/useDevicePermissions';

interface DevicePermissionsPanelProps {
  variant: 'banner' | 'card';
  lang: Language;
  notifPerm: BrowserPermissionState;
  locationPerm: BrowserPermissionState;
  nearestCity: NearestCityDetection | null;
  notifNote?: string | null;
  locationError?: string | null;
  requestingNotif?: boolean;
  requestingLocation?: boolean;
  onRequestNotifications: () => void;
  onRequestLocation: () => void;
  onApplyNearestCity?: (cityId: CityId) => void;
  onDismiss?: () => void;
}

export const DevicePermissionsPanel: React.FC<DevicePermissionsPanelProps> = ({
  variant,
  lang,
  notifPerm,
  locationPerm,
  nearestCity,
  notifNote,
  locationError,
  requestingNotif = false,
  requestingLocation = false,
  onRequestNotifications,
  onRequestLocation,
  onApplyNearestCity,
  onDismiss,
}) => {
  const isBanner = variant === 'banner';

  const notifGranted = notifPerm === 'granted';
  const notifDenied = notifPerm === 'denied';
  const notifUnsupported = notifPerm === 'unsupported';

  const locGranted = locationPerm === 'granted';
  const locDenied = locationPerm === 'denied';
  const locUnsupported = locationPerm === 'unsupported';

  return (
    <section
      data-testid={isBanner ? 'user-permissions-prompt' : 'user-permissions-card'}
      aria-label={
        lang === 'my'
          ? 'အသိပေးချက်နှင့် တည်နေရာ ခွင့်ပြုချက်များ'
          : 'Notifications & Location Permissions'
      }
      className={
        isBanner
          ? 'rounded-3xl bg-[#FFFDF2] dark:bg-slate-900 border border-[#FFCE00]/75 dark:border-yellow-700/60 shadow-[0_8px_24px_-12px_rgba(30,37,56,0.14)] p-4 sm:p-5 space-y-3'
          : 'rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-[0_10px_28px_-14px_rgba(15,23,42,0.09)] p-5 space-y-3.5'
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="h-9 w-9 rounded-2xl bg-[#FFCE00] text-[#1E2538] flex items-center justify-center shrink-0">
            <Bell className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-extrabold text-[#1E2538] dark:text-white">
              {lang === 'my'
                ? 'အသိပေးချက်နှင့် တည်နေရာ ဖွင့်ထားပါ'
                : 'Enable Alerts & Location Access'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5">
              {lang === 'my'
                ? 'ဘိုကင်အတည်ပြုချက်၊ ယာဉ်မောင်းလာကြိုချိန်နှင့် အနီးဆုံး EV ဂိတ်ကို အလွယ်တကူ သိရှိနိုင်ရန် ဖွင့်ပေးပါ။'
                : 'Get booking approval popups, live driver arrival alerts, and detect your nearest EV departure hub.'}
            </p>
          </div>
        </div>

        {isBanner && onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={lang === 'my' ? 'နောက်မှဖွင့်မည်' : 'Dismiss permissions prompt'}
            data-testid="user-permissions-dismiss-btn"
            className="min-h-[32px] min-w-[32px] rounded-xl text-slate-500 hover:text-[#1E2538] dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {/* Notifications Permission Control */}
        <div className="rounded-2xl bg-white/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 p-3 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                notifGranted
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                  : notifDenied
                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                    : 'bg-[#FFF6CC] text-[#1E2538] dark:bg-[#FFCE00]/15 dark:text-[#FFCE00]'
              }`}
            >
              {notifGranted ? (
                <Check className="h-4 w-4" />
              ) : notifDenied ? (
                <ShieldAlert className="h-4 w-4" />
              ) : (
                <Bell className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#1E2538] dark:text-white truncate">
                {lang === 'my' ? 'PWA / Browser အသိပေးချက်' : 'PWA Notifications'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {notifGranted
                  ? lang === 'my'
                    ? 'ဖွင့်ထားပြီးဖြစ်သည်'
                    : 'Active & ready'
                  : notifDenied
                    ? lang === 'my'
                      ? 'ဘရောက်ဇာတွင် ပိတ်ထားသည်'
                      : 'Blocked in browser'
                    : notifUnsupported
                      ? lang === 'my'
                        ? 'မပံ့ပိုးပါ'
                        : 'Not supported'
                      : lang === 'my'
                        ? 'ဘိုကင်နှင့် ယာဉ်မောင်း သတိပေးချက်'
                        : 'Booking & arrival alerts'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={requestingNotif || notifUnsupported}
            onClick={onRequestNotifications}
            data-testid="user-enable-notif-btn"
            className={`min-h-[36px] rounded-xl px-3 text-xs font-extrabold shrink-0 cursor-pointer interactive-press disabled:opacity-50 ${
              notifGranted
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                : notifDenied
                  ? 'bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  : 'bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538] shadow-2xs'
            }`}
          >
            {requestingNotif
              ? '...'
              : notifGranted
                ? lang === 'my'
                  ? 'ဖွင့်ပြီး · စမ်းသပ်'
                  : 'On · Test'
                : notifDenied
                  ? lang === 'my'
                    ? 'ပိတ်ထားသည်'
                    : 'Blocked'
                  : lang === 'my'
                    ? 'ဖွင့်မည်'
                    : 'Turn On'}
          </button>
        </div>

        {/* Location Permission Control */}
        <div className="rounded-2xl bg-white/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 p-3 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                locGranted
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                  : locDenied
                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                    : 'bg-[#FFF6CC] text-[#1E2538] dark:bg-[#FFCE00]/15 dark:text-[#FFCE00]'
              }`}
            >
              {locGranted ? (
                <MapPin className="h-4 w-4" />
              ) : locDenied ? (
                <ShieldAlert className="h-4 w-4" />
              ) : (
                <LocateFixed className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#1E2538] dark:text-white truncate">
                {lang === 'my' ? 'တည်နေရာ (Location)' : 'Location Access'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {nearestCity
                  ? lang === 'my'
                    ? `အနီးဆုံး: ${nearestCity.labelMy} (${nearestCity.distanceKm} km)`
                    : `Near ${nearestCity.labelEn} (${nearestCity.distanceKm} km)`
                  : locGranted
                    ? lang === 'my'
                      ? 'ခွင့်ပြုထားပြီး'
                      : 'Location enabled'
                    : locDenied
                      ? lang === 'my'
                        ? 'ဘရောက်ဇာတွင် ပိတ်ထားသည်'
                        : 'Blocked in browser'
                      : locUnsupported
                        ? lang === 'my'
                          ? 'မပံ့ပိုးပါ'
                          : 'Not supported'
                        : lang === 'my'
                          ? 'အနီးဆုံး EV ဂိတ် ရှာဖွေရန်'
                          : 'Find nearest EV hub'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={requestingLocation || locUnsupported}
            onClick={onRequestLocation}
            data-testid="user-enable-location-btn"
            className={`min-h-[36px] rounded-xl px-3 text-xs font-extrabold shrink-0 cursor-pointer interactive-press disabled:opacity-50 ${
              locGranted
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                : locDenied
                  ? 'bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  : 'bg-[#1E2538] hover:bg-slate-800 dark:bg-[#FFCE00] dark:hover:bg-[#FFD93B] text-[#FFCE00] dark:text-[#1E2538] shadow-2xs'
            }`}
          >
            {requestingLocation
              ? '...'
              : locGranted
                ? lang === 'my'
                  ? 'စစ်ဆေးမည်'
                  : 'Locate'
                : locDenied
                  ? lang === 'my'
                    ? 'ပိတ်ထားသည်'
                    : 'Blocked'
                  : lang === 'my'
                    ? 'ခွင့်ပြုမည်'
                    : 'Allow'}
          </button>
        </div>
      </div>

      {(notifNote || locationError || (nearestCity && onApplyNearestCity)) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="space-y-0.5 text-slate-600 dark:text-slate-300">
            {notifNote && <p>{notifNote}</p>}
            {locationError && (
              <p className="text-amber-700 dark:text-amber-300 font-medium">{locationError}</p>
            )}
          </div>
          {nearestCity && onApplyNearestCity && (
            <button
              type="button"
              onClick={() => onApplyNearestCity(nearestCity.cityId)}
              data-testid="user-use-nearest-city-btn"
              className="min-h-[30px] inline-flex items-center gap-1 rounded-lg bg-[#FFF6CC] dark:bg-[#FFCE00]/15 hover:bg-[#FFCE00] px-2.5 text-[11px] font-extrabold text-[#1E2538] dark:text-[#FFCE00] dark:hover:text-[#1E2538] cursor-pointer"
            >
              <MapPin className="h-3 w-3" />
              {lang === 'my' ? 'ဤမြို့မှ ထွက်ခွာရန် ရွေးမည်' : 'Set as departure city'}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
