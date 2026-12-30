export const ADMIN_PAGE_SIZE = 20;

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export function getTotalPages(totalItems: number, pageSize = ADMIN_PAGE_SIZE): number {
  const safeSize = Math.max(1, Math.floor(pageSize));
  if (totalItems <= 0) return 1;
  return Math.max(1, Math.ceil(totalItems / safeSize));
}

export function clampPage(page: number, totalItems: number, pageSize = ADMIN_PAGE_SIZE): number {
  const totalPages = getTotalPages(totalItems, pageSize);
  if (!Number.isFinite(page)) return 1;
  return Math.min(totalPages, Math.max(1, Math.floor(page)));
}

export function paginateItems<T>(
  items: readonly T[],
  requestedPage: number,
  pageSize = ADMIN_PAGE_SIZE
): PaginatedResult<T> {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalItems = items.length;
  const totalPages = getTotalPages(totalItems, safeSize);
  const page = clampPage(requestedPage, totalItems, safeSize);
  const zeroStart = (page - 1) * safeSize;
  const sliced = items.slice(zeroStart, zeroStart + safeSize);

  return {
    items: sliced,
    page,
    pageSize: safeSize,
    totalItems,
    totalPages,
    startIndex: totalItems === 0 ? 0 : zeroStart + 1,
    endIndex: zeroStart + sliced.length,
    hasPrev: page > 1,
    hasNext: page < totalPages,
  };
}

export const PROGRESSIVE_LIST_BATCH = 5;

export interface ProgressiveWindowResult<T> {
  items: T[];
  shownCount: number;
  totalCount: number;
  hasMore: boolean;
  remainingCount: number;
  nextBatchCount: number;
}

export function getNextVisibleCount(
  currentCount: number,
  totalCount: number,
  batchSize = PROGRESSIVE_LIST_BATCH
): number {
  const safeBatch = Math.max(1, Number.isFinite(batchSize) ? Math.floor(batchSize) : PROGRESSIVE_LIST_BATCH);
  const safeTotal = Math.max(0, Number.isFinite(totalCount) ? Math.floor(totalCount) : 0);
  if (safeTotal === 0) return 0;
  const safeCurrent = Number.isFinite(currentCount) ? Math.max(0, Math.floor(currentCount)) : 0;
  return Math.min(safeTotal, safeCurrent + safeBatch);
}

export function getVisibleWindow<T>(
  items: readonly T[],
  visibleCount: number,
  batchSize = PROGRESSIVE_LIST_BATCH
): ProgressiveWindowResult<T> {
  const safeBatch = Math.max(1, Number.isFinite(batchSize) ? Math.floor(batchSize) : PROGRESSIVE_LIST_BATCH);
  const totalCount = items.length;
  if (totalCount === 0) {
    return {
      items: [],
      shownCount: 0,
      totalCount: 0,
      hasMore: false,
      remainingCount: 0,
      nextBatchCount: 0,
    };
  }
  const normalizedCount = Number.isFinite(visibleCount)
    ? Math.max(safeBatch, Math.floor(visibleCount))
    : safeBatch;
  const clampedCount = Math.min(totalCount, normalizedCount);
  const remainingCount = Math.max(0, totalCount - clampedCount);
  return {
    items: items.slice(0, clampedCount),
    shownCount: clampedCount,
    totalCount,
    hasMore: remainingCount > 0,
    remainingCount,
    nextBatchCount: Math.min(safeBatch, remainingCount),
  };
}

