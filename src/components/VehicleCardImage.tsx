import React, { useEffect, useState } from 'react';
import { CarFront } from 'lucide-react';

interface VehicleCardImageProps {
  src: string;
  alt: string;
  className?: string;
  fit?: 'contain' | 'cover';
}

export const VehicleCardImage: React.FC<VehicleCardImageProps> = ({
  src,
  alt,
  className = '',
  fit = 'contain',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-neutral-50 via-white to-[#FFD302]/15 text-[#0B0F17] ${className}`}
      >
        <CarFront className="h-10 w-10 opacity-60" strokeWidth={1.6} />
        <span className="text-xs font-medium tracking-tight opacity-70 px-3 text-center truncate max-w-full">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <div className={`bg-white flex items-center justify-center overflow-hidden ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={
          fit === 'cover'
            ? 'h-full w-full object-cover'
            : 'h-full w-full object-contain p-1.5 sm:p-2'
        }
      />
    </div>
  );
};
