import React from 'react';
import { Banknote, Lock } from 'lucide-react';
import type { Language, PaymentMethod } from '../types';
import {
  isPaymentMethodEnabled,
  ORDERED_PAYMENT_METHODS,
} from '../constants/payments';

interface PaymentMethodSelectorProps {
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
  label: string;
  lang: Language;
  showHelper?: boolean;
}

export const PaymentMethodSelector: React.FC<PaymentMethodSelectorProps> = ({
  value,
  onChange,
  label,
  lang,
  showHelper = true,
}) => {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          {label}
        </span>
        <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
          {lang === 'my' ? 'ငွေသား (Cash) သာ လက်ခံသည်' : 'Cash only for now'}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {ORDERED_PAYMENT_METHODS.map((pm) => {
          const enabled = isPaymentMethodEnabled(pm);
          const selected = enabled && value === pm;

          if (!enabled) {
            return (
              <button
                key={pm}
                type="button"
                disabled
                aria-disabled="true"
                data-testid={`payment-method-${pm.toLowerCase().replace(/\s+/g, '-')}`}
                title={
                  lang === 'my'
                    ? `${pm} — မကြာမီ ချိတ်ဆက်ပေးပါမည်`
                    : `${pm} — Coming soon`
                }
                className="relative min-h-[46px] rounded-xl border border-dashed border-slate-300/90 dark:border-slate-700/80 bg-slate-100/85 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500 px-2 py-1.5 flex flex-col items-center justify-center gap-0.5 cursor-not-allowed select-none opacity-80"
              >
                <span className="inline-flex items-center gap-1 text-[11px] font-bold leading-none line-through decoration-slate-400/70">
                  <Lock className="h-3 w-3 shrink-0" />
                  <span className="truncate">{pm}</span>
                </span>
                <span className="text-[9.5px] font-semibold leading-none tracking-tight text-slate-400 dark:text-slate-500">
                  {lang === 'my' ? 'မကြာမီ' : 'Soon'}
                </span>
              </button>
            );
          }

          return (
            <button
              key={pm}
              type="button"
              aria-pressed={selected}
              data-testid={`payment-method-${pm.toLowerCase().replace(/\s+/g, '-')}`}
              onClick={() => onChange(pm)}
              className={`min-h-[46px] rounded-xl border px-2 py-1.5 flex flex-col items-center justify-center gap-0.5 interactive-press cursor-pointer ${
                selected
                  ? 'bg-[#1E2538] dark:bg-[#FFCE00] text-white dark:text-[#1E2538] border-[#1E2538] dark:border-[#FFCE00] shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#FFCE00]'
              }`}
            >
              <span className="inline-flex items-center gap-1 text-xs font-extrabold leading-none">
                <Banknote
                  className={`h-3.5 w-3.5 shrink-0 ${
                    selected ? 'text-[#FFCE00] dark:text-[#1E2538]' : 'text-emerald-600'
                  }`}
                />
                <span>{pm}</span>
              </span>
              <span
                className={`text-[9.5px] font-bold leading-none ${
                  selected
                    ? 'text-[#FFCE00]/90 dark:text-[#1E2538]/80'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {lang === 'my' ? 'အသုံးပြုနိုင်' : 'Available'}
              </span>
            </button>
          );
        })}
      </div>

      {showHelper && (
        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug">
          {lang === 'my'
            ? 'KBZPay၊ WavePay နှင့် AYA Pay တို့ကို မကြာမီ ချိတ်ဆက်ပေးပါမည်။'
            : 'KBZPay, WavePay, and AYA Pay will be enabled once mobile pay integration is connected.'}
        </p>
      )}
    </div>
  );
};
