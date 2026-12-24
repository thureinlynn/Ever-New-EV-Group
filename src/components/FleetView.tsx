import React from 'react';
import { ArrowRight, BatteryCharging, Phone, Users, Zap } from 'lucide-react';
import type { Language, Vehicle } from '../types';
import type { TranslationStrings } from '../i18n/translations';
import { formatMmk } from '../utils/availability';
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
    <div className="space-y-6">
      <div className="rounded-3xl bg-[#0B0F17] text-white overflow-hidden shadow-md">
        <div className="h-1.5 w-full ev-livery-stripe" />
        <div className="p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FFD302] tracking-wide mb-2">
              <Zap className="h-3.5 w-3.5 fill-[#FFD302] text-[#FFD302]" />
              {lang === 'my' ? 'လျှပ်စစ်ကား အစီးရေ' : `${activeVehicles.length} Electric Vehicles`}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight [text-wrap:balance]">
              {t.fleet.heroTitle}
            </h1>
            <p className="mt-1.5 text-sm text-slate-300 max-w-2xl leading-relaxed">
              {t.fleet.heroSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onJumpToCharter}
            className="min-h-[44px] self-start sm:self-auto inline-flex items-center gap-2 rounded-xl bg-[#FFD302] hover:bg-[#F2C600] px-5 py-2 text-sm font-extrabold text-[#0B0F17] transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
          >
            {t.fleet.charterThisCar}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {activeVehicles.map((vehicle) => (
          <article
            key={vehicle.id}
            className="rounded-3xl bg-white border border-slate-200/90 overflow-hidden flex flex-col hover:shadow-md hover:border-[#0B0F17]/30 transition-all duration-200"
          >
            <div className="aspect-[16/9] bg-white border-b border-slate-100 overflow-hidden">
              <VehicleCardImage
                src={vehicle.photoUrl}
                alt={vehicle.model}
                className="h-full w-full"
              />
            </div>

            <div className="p-5 flex-1 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">
                      {vehicle.name} · {vehicle.color}
                    </p>
                    <h2 className="font-display text-lg font-extrabold text-[#0B0F17] mt-0.5">
                      {vehicle.model}
                    </h2>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#0B0F17] bg-[#FFD302]/25 border border-[#FFD302]/60 px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
                    {vehicle.plateNumber}
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-3 gap-3 text-xs border-y border-slate-100 py-3">
                  <div>
                    <dt className="text-slate-500 flex items-center gap-1">
                      <BatteryCharging className="h-3.5 w-3.5 text-[#0B0F17]" />
                      {t.common.range}
                    </dt>
                    <dd className="font-bold text-[#0B0F17] mt-0.5 tabular-nums">
                      {vehicle.batteryRangeKm} km
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      {t.fleet.capacity}
                    </dt>
                    <dd className="font-bold text-[#0B0F17] mt-0.5">
                      {vehicle.layout}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 flex items-center gap-1">
                      <Zap className="h-3.5 w-3.5 text-[#CD0006]" />
                      EV
                    </dt>
                    <dd className="font-bold text-[#0B0F17] mt-0.5 truncate">
                      {lang === 'my' ? 'လျှပ်စစ်' : '100% BEV'}
                    </dd>
                  </div>
                </dl>

                <p className="mt-3 text-xs font-medium text-slate-700">
                  {vehicle.batteryNote}
                </p>
                <p className="mt-1.5 text-xs text-slate-500">
                  {vehicle.features.join(' · ')}
                </p>
              </div>

              <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3">
                <div className="text-xs text-slate-600 min-w-0">
                  <span className="block text-slate-500">{t.common.driver}</span>
                  <span className="font-semibold text-[#0B0F17] inline-flex items-center gap-1 truncate">
                    {vehicle.driverName} ·{' '}
                    <Phone className="h-3 w-3 text-slate-400" />
                    <span className="tabular-nums">{vehicle.driverPhone}</span>
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <span className="block text-[11px] font-medium text-slate-500">
                    {t.fleet.charterRate}
                  </span>
                  <span className="font-mono text-base font-extrabold text-[#0B0F17] tabular-nums">
                    {formatMmk(vehicle.charterPriceMmk)}
                  </span>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
