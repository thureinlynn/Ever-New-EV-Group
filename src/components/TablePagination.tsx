import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Language } from '../types';

interface TablePaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  pageSize?: number;
  lang: Language;
  onPageChange: (nextPage: number) => void;
  className?: string;
}

export const TablePagination: React.FC<TablePaginationProps> = ({
  page,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  pageSize = 20,
  lang,
  onPageChange,
  className = '',
}) => {
  if (totalItems === 0) return null;

  const hasPrev = page > 1;
  const hasNext = page < totalPages;

  return (
    <div
      data-testid="table-pagination"
      className={`px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2.5 text-xs print:hidden ${className}`}
    >
      <p className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
        {lang === 'my'
          ? `စုစုပေါင်း ${totalItems} ခုမှ ${startIndex}–${endIndex} ပြနေသည် (${pageSize}/စာမျက်နှာ)`
          : `Showing ${startIndex}–${endIndex} of ${totalItems} (${pageSize}/page)`}
      </p>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={!hasPrev}
          onClick={() => onPageChange(page - 1)}
          aria-label={lang === 'my' ? 'ယခင်စာမျက်နှာ' : 'Previous page'}
          className="min-h-[36px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed px-3 text-xs font-bold text-[#1E2538] dark:text-slate-100 cursor-pointer transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>{lang === 'my' ? 'ရှေ့သို့' : 'Prev'}</span>
        </button>

        <span className="px-2.5 font-mono text-xs font-extrabold text-[#1E2538] dark:text-[#FFCE00] tabular-nums">
          {page} / {totalPages}
        </span>

        <button
          type="button"
          disabled={!hasNext}
          onClick={() => onPageChange(page + 1)}
          aria-label={lang === 'my' ? 'နောက်စာမျက်နှာ' : 'Next page'}
          className="min-h-[36px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed px-3 text-xs font-bold text-[#1E2538] dark:text-slate-100 cursor-pointer transition-colors"
        >
          <span>{lang === 'my' ? 'နောက်စာမျက်နှာ' : 'Next Page'}</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
