import React from 'react';
import { Download, PlusSquare, RefreshCw, Share, WifiOff, X } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations';
import { BrandLogo } from './BrandLogo';

interface PWAInstallModalProps {
  open: boolean;
  isIOS: boolean;
  isInstallable: boolean;
  t: TranslationStrings;
  onInstall: () => void;
  onClose: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  open,
  isIOS,
  isInstallable,
  t,
  onInstall,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-modal-title"
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131B2E] overflow-hidden shadow-2xl border border-slate-100 dark:border-slate-800 animate-sheet-up sm:animate-panel-in pb-safe">
        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <BrandLogo size="md" />
              <div>
                <h3 id="pwa-modal-title" className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  {isIOS ? t.pwa.iosGuideTitle : t.pwa.bannerTitle}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Ever New EV Group</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.pwa.close}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.pwa.bannerDesc}
          </p>

          {isIOS || !isInstallable ? (
            <div className="mt-4 space-y-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 p-4 border border-slate-200/80 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-200">
              <div className="flex items-center gap-2.5">
                <Share className="h-4 w-4 text-[#D97706] dark:text-[#FFCE00] shrink-0" />
                <span>{t.pwa.iosStep1}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <PlusSquare className="h-4 w-4 text-[#D97706] dark:text-[#FFCE00] shrink-0" />
                <span>{t.pwa.iosStep2}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Download className="h-4 w-4 text-[#D97706] dark:text-[#FFCE00] shrink-0" />
                <span>{t.pwa.iosStep3}</span>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={onInstall}
              className="mt-5 w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538] text-sm font-extrabold shadow-sm interactive-press cursor-pointer"
            >
              <Download className="h-4 w-4" />
              {t.pwa.installBtn}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="mt-3 w-full min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-bold interactive-press cursor-pointer"
          >
            {t.pwa.close}
          </button>
        </div>
      </div>
    </div>
  );
};

interface PWAInlineNoticeProps {
  visible: boolean;
  t: TranslationStrings;
  onInstallClick: () => void;
  onDismiss: () => void;
}

export const PWAInlineNotice: React.FC<PWAInlineNoticeProps> = ({
  visible,
  t,
  onInstallClick,
  onDismiss,
}) => {
  if (!visible) return null;

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2.5 transition-colors">
      <div className="flex items-center gap-2.5 min-w-0">
        <BrandLogo size="sm" className="h-8 w-8 rounded-lg" />
        <div className="min-w-0">
          <p className="font-display text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
            <span className="sm:hidden">Ever New EV App</span>
            <span className="hidden sm:inline">{t.pwa.bannerTitle}</span>
          </p>
          <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 truncate">
            {t.pwa.bannerDesc}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onInstallClick}
          className="min-h-[34px] inline-flex items-center gap-1 rounded-xl bg-[#FFD302] hover:bg-yellow-300 px-3 sm:px-3.5 py-1 text-[11px] sm:text-xs font-extrabold text-slate-950 interactive-press cursor-pointer whitespace-nowrap shadow-2xs"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="sm:hidden">Install</span>
          <span className="hidden sm:inline">{t.pwa.installBtn}</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t.pwa.dismiss}
          className="h-8 w-8 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

interface OfflineBarProps {
  isOnline: boolean;
  t: TranslationStrings;
}

export const OfflineBar: React.FC<OfflineBarProps> = ({ isOnline, t }) => {
  if (isOnline) return null;

  return (
    <div className="bg-slate-900 text-white text-xs font-bold px-4 py-2 flex items-center justify-center gap-2">
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" />
      <span>{t.pwa.offlineBadge}</span>
    </div>
  );
};

interface AppUpdateBarProps {
  visible: boolean;
  isUpdating: boolean;
  lang: 'my' | 'en';
  onUpdate: () => void;
}

export const AppUpdateBar: React.FC<AppUpdateBarProps> = ({
  visible,
  isUpdating,
  lang,
  onUpdate,
}) => {
  if (!visible) return null;

  return (
    <div
      data-testid="app-update-bar"
      role="status"
      aria-live="polite"
      className="bg-[#1E2538] text-white border-b border-[#FFCE00]/40 px-4 py-2 flex items-center justify-center gap-3 text-xs"
    >
      <span className="font-semibold text-slate-100">
        {lang === 'my'
          ? 'Ever New EV ဗားရှင်းအသစ် ရရှိပါပြီ။'
          : 'A newer version of Ever New EV is available.'}
      </span>
      <button
        type="button"
        disabled={isUpdating}
        onClick={onUpdate}
        className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFCE00] hover:bg-[#FFD93B] disabled:opacity-70 text-[#1E2538] px-3 py-1 font-extrabold cursor-pointer interactive-press whitespace-nowrap"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
        {isUpdating
          ? lang === 'my'
            ? 'ပြင်ဆင်နေသည်...'
            : 'Updating...'
          : lang === 'my'
            ? 'ယခု အပ်ဒိတ်လုပ်မည်'
            : 'Update Now'}
      </button>
    </div>
  );
};
