import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { Language } from '../types';
import { CarSeatIcon } from './CarSeatIcon';
import { BrandLogo } from './BrandLogo';

interface OnboardingModalProps {
  open: boolean;
  lang: Language;
  onFinish: () => void;
}

interface StepItem {
  titleMy: string;
  titleEn: string;
  descMy: string;
  descEn: string;
  icon: React.ReactNode;
}

const STEPS: StepItem[] = [
  {
    titleMy: 'လမ်းကြောင်းနှင့် ရက်စွဲ ရွေးချယ်ပါ',
    titleEn: 'Pick Route & Travel Date',
    descMy:
      'ထွက်ခွာမြို့နှင့် သွားမည့်မြို့ (တောင်ငူ၊ ရန်ကုန်၊ နေပြည်တော်၊ မန္တလေး၊ ပဲခူး) ကို ရွေးချယ်ပြီး လာမည့် ၇ ရက်အတွင်း ခရီးစဉ်များကို ကြည့်ရှုပါ။',
    descEn:
      'Choose any origin and destination city across our EV network and browse published departures for the next 7 days.',
    icon: <MapPin className="h-7 w-7" />,
  },
  {
    titleMy: 'ထိုင်ခုံရွေး သို့မဟုတ် ကားစင်းလုံးငှားပါ',
    titleEn: 'Choose Your Seat or Charter',
    descMy:
      'EV ကားအတွင်းပုံစံပေါ်တွင် ကြိုက်နှစ်သက်ရာ ထိုင်ခုံကို ရွေးချယ်ပါ သို့မဟုတ် မိသားစုအတွက် ကားအပြည့်ငှား (Charter) နိုင်ပါသည်။',
    descEn:
      'Tap available seats on the live cabin map with transparent MMK pricing, or charter a whole EV for private travel.',
    icon: <CarSeatIcon className="h-7 w-7" />,
  },
  {
    titleMy: 'အကောင့်ဖွင့်ပြီး ဘိုကင်အတည်ပြုပါ',
    titleEn: 'Sign In to Book & Save',
    descMy:
      'ထိုင်ခုံ သို့မဟုတ် ကားငှား မှာယူရန် အကောင့်တစ်ခု ဖွင့်ထားရန် လိုအပ်ပါသည်။ Google သို့မဟုတ် Email ဖြင့် အလွယ်တကူ ဝင်နိုင်ပါသည်။',
    descEn:
      'An account is required to confirm bookings so your tickets and history stay safely synced across devices.',
    icon: <UserPlus className="h-7 w-7" />,
  },
  {
    titleMy: 'လက်မှတ်နှင့် အခြေအနေကို စစ်ဆေးပါ',
    titleEn: 'Track Booking Status Live',
    descMy:
      'Profile စာမျက်နှာတွင် လက်ရှိ ခရီးစဉ်အခြေအနေ (Pending / Confirmed / Picked Up)၊ E-Ticket နှင့် Dark Mode ဆက်တင်များကို ကြည့်ရှုနိုင်ပါသည်။',
    descEn:
      'View your active booking progress, copy your ticket code, update your name or password, and switch Light/Dark mode in Profile.',
    icon: <CheckCircle2 className="h-7 w-7" />,
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  lang,
  onFinish,
}) => {
  const [step, setStep] = useState(0);

  if (!open) return null;

  const isLast = step === STEPS.length - 1;
  const active = STEPS[step];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-100 dark:border-slate-800 shadow-2xl overflow-hidden animate-sheet-up sm:animate-panel-in pb-safe">
        {/* Top bar */}
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <div className="flex items-center gap-2.5">
            <BrandLogo size="sm" className="h-8 w-8 rounded-lg" />
            <div>
              <p className="font-display text-sm font-extrabold text-slate-900 dark:text-slate-100 leading-tight">
                {lang === 'my' ? 'Ever New EV မှ ကြိုဆိုပါတယ်' : 'Welcome to Ever New EV'}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {lang === 'my'
                  ? `အဆင့် ${step + 1} / ${STEPS.length}`
                  : `Step ${step + 1} of ${STEPS.length}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onFinish}
            aria-label={lang === 'my' ? 'ကျော်မည်' : 'Skip intro'}
            className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Animated step body */}
        <div key={step} className="px-6 py-6 text-center space-y-4 animate-panel-in">
          <div className="mx-auto h-16 w-16 rounded-2xl bg-[#FFF6CC] dark:bg-[#FFCE00]/15 border border-[#FFCE00]/60 dark:border-[#FFCE00]/40 text-[#D97706] dark:text-[#FFCE00] flex items-center justify-center">
            {active.icon}
          </div>

          <div className="space-y-2">
            <h2
              id="onboarding-title"
              className="font-display text-xl font-extrabold text-[#1E2538] dark:text-white leading-snug"
            >
              {lang === 'my' ? active.titleMy : active.titleEn}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-sm mx-auto">
              {lang === 'my' ? active.descMy : active.descEn}
            </p>
          </div>

          {step === 2 && (
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <ShieldCheck className="h-3.5 w-3.5 text-[#FF9E1A] dark:text-[#FFCE00]" />
              {lang === 'my'
                ? 'အချက်အလက်များကို လုံခြုံစွာ သိမ်းဆည်းပေးပါသည်'
                : 'Secured with Firebase Auth & atomic booking locks'}
            </div>
          )}
        </div>

        {/* Progress dots */}
        <div className="flex items-center justify-center gap-1.5 pb-4" aria-label="Intro progress">
          {STEPS.map((s, idx) => (
            <button
              key={s.titleEn}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={`Step ${idx + 1}`}
              className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${
                idx === step
                  ? 'w-6 bg-[#1E2538] dark:bg-[#FFCE00]'
                  : 'w-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600'
              }`}
            />
          ))}
        </div>

        {/* Footer buttons */}
        <div className="px-5 pb-5 flex items-center justify-between gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-4">
          {step === 0 ? (
            <button
              type="button"
              onClick={onFinish}
              className="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              {lang === 'my' ? 'ကျော်သွားမည်' : 'Skip'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4" />
              {lang === 'my' ? 'နောက်သို့' : 'Back'}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (isLast) {
                onFinish();
              } else {
                setStep((s) => Math.min(STEPS.length - 1, s + 1));
              }
            }}
            className="min-h-[46px] flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538] text-sm font-extrabold px-5 shadow-sm interactive-press cursor-pointer whitespace-nowrap"
          >
            <span>
              {isLast
                ? lang === 'my'
                  ? 'စတင်အသုံးပြုမည်'
                  : 'Get Started'
                : lang === 'my'
                  ? 'ရှေ့သို့'
                  : 'Next'}
            </span>
            {!isLast && <ArrowRight className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};
