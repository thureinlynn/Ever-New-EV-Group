import React from 'react';
import { Download, PlusSquare, Share, WifiOff, X } from 'lucide-react';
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B0F17]/65 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-modal-title"
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white overflow-hidden shadow-2xl border border-slate-200 animate-sheet-up sm:animate-panel-in pb-safe">
        <div className="h-1.5 w-full ev-livery-stripe" />
        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <BrandLogo size="md" />
              <div>
                <h3 id="pwa-modal-title" className="font-display text-base font-extrabold text-[#0B0F17]">
                  {isIOS ? t.pwa.iosGuideTitle : t.pwa.bannerTitle}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Ever New EV Group</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.pwa.close}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <p className="mt-4 text-sm text-slate-600 leading-relaxed">
            {t.pwa.bannerDesc}
          </p>

          {isIOS || !isInstallable ? (
            <div className="mt-4 space-y-2.5 rounded-2xl bg-[#F6F7F9] p-4 border border-slate-200/80 text-sm text-slate-800">
              <div className="flex items-center gap-2.5">
                <Share className="h-4 w-4 text-[#CD0006] shrink-0" />
                <span>{t.pwa.iosStep1}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <PlusSquare className="h-4 w-4 text-[#CD0006] shrink-0" />
                <span>{t.pwa.iosStep2}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Download className="h-4 w-4 text-[#CD0006] shrink-0" />
                <span>{t.pwa.iosStep3}</span>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={onInstall}
              className="mt-5 w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#FFD302] hover:bg-[#F2C600] text-[#0B0F17] text-sm font-extrabold transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
              {t.pwa.installBtn}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="mt-3 w-full min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0B0F17] text-sm font-bold transition-colors cursor-pointer"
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
    <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <BrandLogo size="sm" className="h-8 w-8 rounded-lg" />
        <div className="min-w-0">
          <p className="font-display text-xs sm:text-sm font-extrabold text-[#0B0F17] truncate">
            <span className="sm:hidden">Ever New EV App</span>
            <span className="hidden sm:inline">{t.pwa.bannerTitle}</span>
          </p>
          <p className="hidden sm:block text-xs text-slate-600 truncate">
            {t.pwa.bannerDesc}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onInstallClick}
          className="min-h-[34px] inline-flex items-center gap-1 rounded-xl bg-[#FFD302] hover:bg-[#F2C600] px-3 sm:px-3.5 py-1 text-[11px] sm:text-xs font-extrabold text-[#0B0F17] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="sm:hidden">Install</span>
          <span className="hidden sm:inline">{t.pwa.installBtn}</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t.pwa.dismiss}
          className="h-8 w-8 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-[#0B0F17] hover:bg-slate-100 transition-colors cursor-pointer"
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
    <div className="bg-[#CD0006] text-white text-xs font-bold px-4 py-2 flex items-center justify-center gap-2">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>{t.pwa.offlineBadge}</span>
    </div>
  );
};
