import React from 'react';
import { ArrowRight, BatteryCharging, Phone, Users, Zap } from 'lucide-react';
import type { Language, Vehicle } from '../types';
import type { TranslationStrings } from '../i18n/translations';
import { formatMmk } from '../utils/availability';
import { REAL_BZ3X_PHOTO } from '../utils/vehicleVisuals';
import { VehicleCardImage } from './VehicleCardImage';

interface FleetViewProps {
  vehicles: Vehicle[];
  lang: Language;
  t: TranslationStrings;
  onJumpToCharter: () => void;
}

export const FleetView: React.FC<FleetViewProps> = ({
  vehicles,
  lang,
  t,
  onJumpToCharter,
}) => {
  const activeVehicles = vehicles.filter((v) => v.active);

  return (
    <div className="space-y-6 animate-view-in">
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 tracking-wide mb-1">
            <Zap className="h-3.5 w-3.5" />
            {lang === 'my' ? 'လျှပ်စစ်ကား အစီးရေ' : `${activeVehicles.length} Electric Vehicles`}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-[1.35]">
            {t.fleet.heroTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
            {t.fleet.heroSubtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onJumpToCharter}
          className="min-h-[44px] self-start sm:self-center inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2 text-sm font-bold text-white interactive-press cursor-pointer whitespace-nowrap shrink-0"
        >
          {t.fleet.charterThisCar}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {activeVehicles.map((vehicle, idx) => {
          const imgSrc = vehicle.photoUrl || vehicle.photoDataUrl || '';
          return (
            <article
              key={vehicle.id}
              style={{ animationDelay: `${Math.min(idx, 5) * 45}ms` }}
              className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden flex flex-col hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md interactive-card animate-card-in"
            >
              <div className="aspect-[16/9] bg-white dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 overflow-hidden">
                <VehicleCardImage
                  src={imgSrc}
                  alt={vehicle.model}
                  fallbackSrc={REAL_BZ3X_PHOTO}
                  className="h-full w-full"
                />
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {vehicle.name} · {vehicle.color}
                      </p>
                      <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                        {vehicle.model}
                      </h2>
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
                      {vehicle.plateNumber}
                    </span>
                  </div>

                  <dl className="mt-4 grid grid-cols-3 gap-3 text-xs border-y border-slate-100 dark:border-slate-800 py-3">
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <BatteryCharging className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        {t.common.range}
                      </dt>
                      <dd className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                        {vehicle.batteryRangeKm} km
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        {t.fleet.capacity}
                      </dt>
                      <dd className="font-bold text-slate-900 dark:text-white mt-0.5">
                        {vehicle.layout}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <Zap className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        EV
                      </dt>
                      <dd className="font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                        {lang === 'my' ? 'လျှပ်စစ်' : '100% BEV'}
                      </dd>
                    </div>
                  </dl>

                  <p className="mt-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                    {vehicle.batteryNote}
                  </p>
                  {vehicle.features.length > 0 && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {vehicle.features.join(' · ')}
                    </p>
                  )}
                </div>

                <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-600 dark:text-slate-300 min-w-0">
                    <span className="block text-slate-500 dark:text-slate-400">{t.common.driver}</span>
                    <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1 truncate">
                      {vehicle.driverName}
                      {vehicle.driverPhone && (
                        <>
                          {' · '}
                          <Phone className="h-3 w-3 text-slate-400" />
                          <span className="tabular-nums">{vehicle.driverPhone}</span>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {t.fleet.charterRate}
                    </span>
                    <span className="font-mono text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {formatMmk(vehicle.charterPriceMmk)}
                    </span>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
