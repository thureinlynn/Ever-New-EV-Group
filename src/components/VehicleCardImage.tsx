import React, { useEffect, useState } from 'react';
import { CarFront } from 'lucide-react';
import { EV_VISUALS } from '../utils/vehicleVisuals';

interface VehicleCardImageProps {
  src: string;
  alt: string;
  className?: string;
  fit?: 'contain' | 'cover';
  fallbackSrc?: string;
  priority?: boolean;
}

export const VehicleCardImage: React.FC<VehicleCardImageProps> = ({
  src,
  alt,
  className = '',
  fit = 'contain',
  fallbackSrc,
  priority = false,
}) => {
  const [stage, setStage] = useState<'primary' | 'fallback' | 'icon'>(
    src ? 'primary' : fallbackSrc ? 'fallback' : 'icon'
  );

  useEffect(() => {
    setStage(src ? 'primary' : fallbackSrc ? 'fallback' : 'icon');
  }, [src, fallbackSrc]);

  if (stage === 'icon') {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-slate-50 dark:bg-slate-800 text-slate-400 ${className}`}
      >
        <CarFront className="h-9 w-9 text-red-600/70 dark:text-[#FFD302]/70" strokeWidth={1.6} />
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 px-3 text-center truncate max-w-full">
          {alt}
        </span>
      </div>
    );
  }

  const activeSrc = stage === 'primary' ? src : fallbackSrc || EV_VISUALS.bz3x;

  return (
    <div className={`bg-white dark:bg-slate-900 flex items-center justify-center overflow-hidden ${className}`}>
      <img
        src={activeSrc}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        referrerPolicy="no-referrer"
        onError={() => {
          if (stage === 'primary' && (fallbackSrc || EV_VISUALS.bz3x)) {
            setStage('fallback');
          } else {
            setStage('icon');
          }
        }}
        className={
          fit === 'cover'
            ? 'h-full w-full object-cover'
            : 'h-full w-full object-contain p-2'
        }
      />
    </div>
  );
};
