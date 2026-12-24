import React from 'react';

interface CarSeatIconProps {
  className?: string;
}

/**
 * Clean car seat icon matching Lucide stroke aesthetics for the Book Seat nav tab.
 */
export const CarSeatIcon: React.FC<CarSeatIconProps> = ({ className = 'h-5 w-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* Headrest */}
    <rect x="6" y="2.5" width="6" height="4" rx="1.5" />
    {/* Backrest tilted slightly back */}
    <path d="M6.5 6.5L5.5 14.5C5.3 16 6.5 17 8 17H16.5C18 17 19 16 19 14.5C19 13 18 12.2 16.5 12.2H10.5L9.8 6.5" />
    {/* Seat bolster / base mount */}
    <path d="M8.5 17V21" />
    <path d="M16 17V21" />
    <path d="M6 21H18.5" />
  </svg>
);
