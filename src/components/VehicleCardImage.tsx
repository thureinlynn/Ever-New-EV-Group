import React, { useEffect, useState } from 'react';
import { CarFront } from 'lucide-react';
import { EV_VISUALS, REAL_BZ3X_PHOTO, resolveDefaultCarPhoto } from '../utils/vehicleVisuals';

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
  const resolvedPrimary = resolveDefaultCarPhoto(src);
  const resolvedFallback = resolveDefaultCarPhoto(fallbackSrc || EV_VISUALS.bz3x);

  const [stage, setStage] = useState<'primary' | 'fallback' | 'icon'>(
    resolvedPrimary ? 'primary' : resolvedFallback ? 'fallback' : 'icon'
  );

  useEffect(() => {
    setStage(resolvedPrimary ? 'primary' : resolvedFallback ? 'fallback' : 'icon');
  }, [resolvedPrimary, resolvedFallback]);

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

  const activeSrc = stage === 'primary' ? resolvedPrimary : resolvedFallback;
  const isTransparentDefault = activeSrc === REAL_BZ3X_PHOTO;

  return (
    <div
      className={`flex items-center justify-center overflow-hidden ${
        isTransparentDefault ? 'bg-transparent' : 'bg-white dark:bg-slate-900'
      } ${className}`}
    >
      <img
        src={activeSrc}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        referrerPolicy="no-referrer"
        onError={() => {
          if (stage === 'primary' && resolvedFallback && resolvedFallback !== resolvedPrimary) {
            setStage('fallback');
          } else {
            setStage('icon');
          }
        }}
        className={
          fit === 'cover'
            ? 'h-full w-full object-cover'
            : isTransparentDefault
              ? 'h-full w-full object-contain scale-[1.16] p-0.5'
              : 'h-full w-full object-contain p-2'
        }
      />
    </div>
  );
};
