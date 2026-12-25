import React from 'react';

interface BrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Displays the official Ever New EV rounded-square app icon on crisp #FFD302 gold,
 * tightly scaled to crop the white outer shadow from the source JPEG.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = '',
  size = 'md',
}) => {
  const dims =
    size === 'sm'
      ? 'h-9 w-9 rounded-xl'
      : size === 'lg'
        ? 'h-16 w-16 rounded-2xl'
        : 'h-10 w-10 rounded-xl';

  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden bg-[#FFD302] ring-1 ring-black/10 shadow-xs shrink-0 ${dims} ${className}`}
    >
      <img
        src="/assets/aistudio/1000300798_47157edb.jpg"
        alt="Ever New EV logo"
        decoding="async"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover scale-[1.36]"
      />
    </span>
  );
};
