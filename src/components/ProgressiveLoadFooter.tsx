import React from 'react';
import { ChevronDown } from 'lucide-react';
import type { Language } from '../types';

interface ProgressiveLoadFooterProps {
  shownCount: number;
  totalCount: number;
  hasMore: boolean;
  nextBatchCount: number;
  batchSize?: number;
  lang: Language;
  sentinelRef: (node: HTMLDivElement | null) => void;
  onLoadMore: () => void;
  testId?: string;
}

export const ProgressiveLoadFooter: React.FC<ProgressiveLoadFooterProps> = ({
  shownCount,
  totalCount,
  hasMore,
  nextBatchCount,
  batchSize = 5,
  lang,
  sentinelRef,
  onLoadMore,
  testId,
}) => {
  if (totalCount === 0) return null;

  return (
    <div
      ref={sentinelRef}
      data-testid={testId}
      className="pt-2 flex flex-col items-center justify-center gap-2"
    >
      {hasMore ? (
        <button
          type="button"
          onClick={onLoadMore}
          data-testid={testId ? `${testId}-more` : undefined}
          className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2 text-xs font-extrabold text-[#1E2538] dark:text-slate-200 shadow-2xs cursor-pointer interactive-press tabular-nums"
        >
          <span>
            {lang === 'my'
              ? `${totalCount} ခုအနက် ${shownCount} ခုပြထားသည် · နောက်ထပ် ${nextBatchCount} ခု ထပ်ကြည့်ရန်`
              : `Showing ${shownCount} of ${totalCount} · Scroll or tap to load ${nextBatchCount} more`}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
        </button>
      ) : (
        totalCount > batchSize && (
          <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums py-1">
            {lang === 'my'
              ? `စုစုပေါင်း ${totalCount} ခုလုံး ပြသပြီးပါပြီ`
              : `Showing all ${totalCount}`}
          </p>
        )
      )}
    </div>
  );
};
