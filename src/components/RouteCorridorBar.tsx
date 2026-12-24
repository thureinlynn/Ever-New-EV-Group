import React from 'react';
import { ArrowLeftRight, ArrowRight, Zap } from 'lucide-react';
import type { Language, RouteId } from '../types';
import { getRouteEndpoints } from '../utils/availability';
import type { TranslationStrings } from '../i18n/translations';
import { REAL_BZ3X_PHOTO } from '../utils/vehicleVisuals';

interface RouteCorridorBarProps {
  route: RouteId;
  lang: Language;
  t: TranslationStrings;
  onSwapRoute?: () => void;
  showHeroCar?: boolean;
}

export const RouteCorridorBar: React.FC<RouteCorridorBarProps> = ({
  route,
  lang,
  t,
  onSwapRoute,
  showHeroCar = true,
}) => {
  const { from, to } = getRouteEndpoints(route, lang);

  return (
    <section className="relative rounded-3xl bg-[#0B0F17] text-white overflow-hidden shadow-lg shadow-slate-900/10">
      {/* Official Gold + Crimson Livery Accent Bar */}
      <div className="h-1.5 w-full ev-livery-stripe" />

      <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
        {/* Left: Route & Corridor Express Info */}
        <div
          className={`${
            showHeroCar ? 'md:col-span-7 lg:col-span-8' : 'md:col-span-12'
          } p-5 sm:p-7 flex flex-col justify-between gap-5`}
        >
          <div className="space-y-2.5">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FFD302] tracking-wide">
              <Zap className="h-3.5 w-3.5 fill-[#FFD302] text-[#FFD302]" />
              {t.corridor.title}
            </p>

            <div className="flex flex-wrap items-center gap-3 sm:gap-4 font-display">
              <span className="text-2xl sm:text-4xl font-extrabold tracking-tight">
                {from}
              </span>
              <span className="flex items-center gap-1.5 flex-1 min-w-[64px] max-w-[140px]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#FFD302] shrink-0" />
                <span className="h-[2px] flex-1 border-t-2 border-dashed border-white/35" />
                <ArrowRight className="h-4 w-4 text-[#CD0006] shrink-0" strokeWidth={2.8} />
              </span>
              <span className="text-2xl sm:text-4xl font-extrabold tracking-tight">
                {to}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300 tabular-nums">
              <span>{t.corridor.evExpress}</span>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span>{t.corridor.distance}</span>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span>{t.corridor.duration}</span>
            </div>

            {onSwapRoute && (
              <button
                type="button"
                onClick={onSwapRoute}
                aria-label={lang === 'my' ? 'လမ်းကြောင်း ပြောင်းမည်' : 'Swap route direction'}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#FFD302] hover:bg-[#F2C600] px-3.5 py-1.5 text-xs font-extrabold text-[#0B0F17] transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                {lang === 'my' ? 'အပြန်လမ်း ပြောင်းမည်' : 'Swap Direction'}
              </button>
            )}
          </div>
        </div>

        {/* Right: Real Flagship Toyota bZ3X EV Studio Showcase */}
        {showHeroCar && (
          <div className="hidden md:flex md:col-span-5 lg:col-span-4 bg-white items-center justify-center p-4 relative overflow-hidden">
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[radial-gradient(circle_at_50%_75%,rgba(255,211,2,0.16),transparent_65%)]"
            />
            <img
              src={REAL_BZ3X_PHOTO}
              alt="Ever New EV Toyota bZ3X"
              referrerPolicy="no-referrer"
              className="relative z-10 h-44 w-full object-contain mix-blend-multiply"
            />
          </div>
        )}
      </div>
    </section>
  );
};
