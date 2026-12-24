import React from 'react';
import { Cookie } from 'lucide-react';
import type { Language } from '../types';

interface CookieConsentBannerProps {
  visible: boolean;
  lang: Language;
  onAccept: () => void;
}

export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({
  visible,
  lang,
  onAccept,
}) => {
  if (!visible) return null;

  return (
    <aside
      aria-label={lang === 'my' ? 'Cookie သဘောတူညီချက်' : 'Cookie notice'}
      className="fixed z-40 left-3 right-3 bottom-[74px] md:bottom-5 md:left-auto md:right-5 md:max-w-md rounded-2xl bg-slate-900 dark:bg-slate-800 text-white border border-slate-700/80 shadow-xl px-4 py-3 flex items-center gap-3 animate-cookie-in"
    >
      <div className="h-9 w-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
        <Cookie className="h-5 w-5" />
      </div>
      <p className="flex-1 min-w-0 text-xs leading-relaxed text-slate-200">
        {lang === 'my'
          ? 'အကောင့်ဝင်မှု၊ ဘာသာစကားနှင့် Theme ဆက်တင်များ သိမ်းဆည်းရန် Cookies / Local storage ကို အသုံးပြုပါသည်။'
          : 'We use cookies and local storage to keep your login session, language, and theme preferences.'}
      </p>
      <button
        type="button"
        onClick={onAccept}
        className="min-h-[38px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold px-4 interactive-press cursor-pointer whitespace-nowrap shrink-0"
      >
        {lang === 'my' ? 'လက်ခံမည်' : 'Accept'}
      </button>
    </aside>
  );
};
