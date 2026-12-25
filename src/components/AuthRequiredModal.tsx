import React from 'react';
import { createPortal } from 'react-dom';
import { LogIn, UserPlus, X } from 'lucide-react';
import type { Language } from '../types';

interface AuthRequiredModalProps {
  open: boolean;
  lang: Language;
  contextLabel?: string;
  onCreateAccount: () => void;
  onSignIn: () => void;
  onClose: () => void;
}

export const AuthRequiredModal: React.FC<AuthRequiredModalProps> = ({
  open,
  lang,
  contextLabel,
  onCreateAccount,
  onSignIn,
  onClose,
}) => {
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-required-title"
    >
      <div className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-100 dark:border-slate-800 shadow-2xl overflow-hidden animate-sheet-up sm:animate-panel-in pb-safe">
        <div className="px-5 pt-4 pb-2 flex items-center justify-between">
          <div className="h-10 w-10 rounded-xl bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#D97706] dark:text-[#FFCE00] flex items-center justify-center">
            <UserPlus className="h-5 w-5" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'my' ? 'ပိတ်မည်' : 'Close'}
            className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5 pb-5 space-y-4">
          <div className="space-y-1.5">
            <h3
              id="auth-required-title"
              className="font-display text-lg font-extrabold text-slate-900 dark:text-white"
            >
              {lang === 'my'
                ? 'ဘိုကင်မှာယူရန် အကောင့်လိုအပ်ပါသည်'
                : 'Account required to book'}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {contextLabel
                ? `${contextLabel} — `
                : ''}
              {lang === 'my'
                ? 'လက်မှတ်နှင့် ခရီးစဉ်အခြေအနေများကို သိမ်းဆည်းစစ်ဆေးနိုင်ရန် အကောင့်ဖွင့်ပြီး သို့မဟုတ် ဝင်ရောက်ပြီး ဆက်လက်မှာယူပါ။'
                : 'Create a free account or sign in so your ticket and live booking status stay saved in your Profile.'}
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onCreateAccount}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538] text-sm font-extrabold shadow-sm interactive-press cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              {lang === 'my' ? 'အကောင့်အသစ် ဖွင့်မည်' : 'Create Account'}
            </button>
            <button
              type="button"
              onClick={onSignIn}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-bold interactive-press cursor-pointer"
            >
              <LogIn className="h-4 w-4" />
              {lang === 'my' ? 'ရှိပြီးသား အကောင့်ဖြင့် ဝင်မည်' : 'Sign In'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
