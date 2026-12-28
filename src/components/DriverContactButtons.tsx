import React from 'react';
import { MessageCircle, PhoneCall } from 'lucide-react';
import type { Language } from '../types';
import { formatTelHref, formatViberHref } from '../utils/driverProfile';

interface DriverContactButtonsProps {
  phone?: string | null;
  viberNumber?: string | null;
  driverName?: string;
  lang: Language;
  compact?: boolean;
}

export const DriverContactButtons: React.FC<DriverContactButtonsProps> = ({
  phone,
  viberNumber,
  driverName,
  lang,
  compact = false,
}) => {
  const telHref = formatTelHref(phone);
  const viberHref = formatViberHref(viberNumber || phone);

  if (!telHref && !viberHref) return null;

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {telHref && (
        <a
          href={telHref}
          onClick={(e) => e.stopPropagation()}
          title={driverName ? `Call ${driverName} (${phone})` : `Call ${phone}`}
          className={`inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors interactive-press whitespace-nowrap ${
            compact ? 'min-h-[30px] px-2.5 text-[11px]' : 'min-h-[36px] px-3 text-xs'
          }`}
        >
          <PhoneCall className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
          <span>{lang === 'my' ? 'ဖုန်းခေါ်' : 'Call'}</span>
        </a>
      )}
      {viberHref && (
        <a
          href={viberHref}
          onClick={(e) => e.stopPropagation()}
          title={driverName ? `Viber ${driverName}` : 'Message on Viber'}
          className={`inline-flex items-center gap-1 rounded-xl bg-[#7360F2] hover:bg-[#5F4CE0] text-white font-bold transition-colors interactive-press whitespace-nowrap ${
            compact ? 'min-h-[30px] px-2.5 text-[11px]' : 'min-h-[36px] px-3 text-xs'
          }`}
        >
          <MessageCircle className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
          <span>Viber</span>
        </a>
      )}
    </div>
  );
};
