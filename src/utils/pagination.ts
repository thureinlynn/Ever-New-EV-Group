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
