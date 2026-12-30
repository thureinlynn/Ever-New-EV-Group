import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PROGRESSIVE_LIST_BATCH,
  getNextVisibleCount,
  getVisibleWindow,
  type ProgressiveWindowResult,
} from '../utils/pagination';

export interface UseProgressiveListResult<T> extends ProgressiveWindowResult<T> {
  batchSize: number;
  sentinelRef: (node: HTMLDivElement | null) => void;
  loadMore: () => void;
  reset: () => void;
}

const AUTO_LOAD_COOLDOWN_MS = 260;
const RESET_SCROLL_SETTLE_MS = 160;

export function useProgressiveList<T>(
  items: readonly T[],
  resetKey?: string | number,
  batchSize = PROGRESSIVE_LIST_BATCH
): UseProgressiveListResult<T> {
  const safeBatch = Math.max(
    1,
    Number.isFinite(batchSize) ? Math.floor(batchSize) : PROGRESSIVE_LIST_BATCH
  );

  const [countState, setCountState] = useState<{
    key: string | number | undefined;
    count: number;
  }>({
    key: resetKey,
    count: safeBatch,
  });

  // Synchronously clamp to 5 on the very render where resetKey changes
  const visibleCount = countState.key === resetKey ? countState.count : safeBatch;

  const [sentinelNode, setSentinelNode] = useState<HTMLDivElement | null>(null);

  const totalCountRef = useRef<number>(items.length);
  totalCountRef.current = items.length;

  const hasMoreRef = useRef<boolean>(false);
  const scrollEngagedRef = useRef<boolean>(false);
  const isSentinelVisibleRef = useRef<boolean>(false);
  const lastAutoLoadAtRef = useRef<number>(0);
  const resetAtRef = useRef<number>(Date.now());
  const lastWindowScrollYRef = useRef<number>(
    typeof window !== 'undefined' ? window.scrollY : 0
  );
  const touchStartYRef = useRef<number | null>(null);

  useEffect(() => {
    setCountState({ key: resetKey, count: safeBatch });
    scrollEngagedRef.current = false;
    isSentinelVisibleRef.current = false;
    lastAutoLoadAtRef.current = 0;
    resetAtRef.current = Date.now();
    lastWindowScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
  }, [resetKey, safeBatch]);

  const loadMore = useCallback(() => {
    setCountState((prev) => {
      const base = prev.key === resetKey ? prev.count : safeBatch;
      return {
        key: resetKey,
        count: getNextVisibleCount(base, totalCountRef.current, safeBatch),
      };
    });
  }, [resetKey, safeBatch]);

  const reset = useCallback(() => {
    setCountState({ key: resetKey, count: safeBatch });
    scrollEngagedRef.current = false;
    lastAutoLoadAtRef.current = 0;
    resetAtRef.current = Date.now();
  }, [resetKey, safeBatch]);

  const windowResult = useMemo(
    () => getVisibleWindow(items, visibleCount, safeBatch),
    [items, visibleCount, safeBatch]
  );

  hasMoreRef.current = windowResult.hasMore;

  const tryAutoLoad = useCallback(() => {
    if (!scrollEngagedRef.current || !isSentinelVisibleRef.current || !hasMoreRef.current) {
      return;
    }
    const now = Date.now();
    if (now - lastAutoLoadAtRef.current < AUTO_LOAD_COOLDOWN_MS) {
      return;
    }
    lastAutoLoadAtRef.current = now;
    loadMore();
  }, [loadMore]);

  // Engage progressive loading only on genuine downward scroll / swipe-up gestures
  useEffect(() => {
    const onScroll = (event: Event) => {
      const now = Date.now();
      const target = event.target;
      const isDocumentScroll =
        target === window ||
        target === document ||
        target === document.documentElement ||
        target === document.body;

      if (isDocumentScroll) {
        const currentY = window.scrollY;
        const movedDown = currentY > lastWindowScrollYRef.current + 4;
        lastWindowScrollYRef.current = currentY;
        if (now - resetAtRef.current < RESET_SCROLL_SETTLE_MS || !movedDown) {
          return;
        }
        scrollEngagedRef.current = true;
        tryAutoLoad();
        return;
      }

      if (now - resetAtRef.current < RESET_SCROLL_SETTLE_MS) {
        return;
      }
      const el = target as HTMLElement | null;
      if (el && typeof el.scrollTop === 'number' && el.scrollTop > 4) {
        scrollEngagedRef.current = true;
        tryAutoLoad();
      }
    };

    const onWheel = (event: WheelEvent) => {
      if (Date.now() - resetAtRef.current < RESET_SCROLL_SETTLE_MS) {
        return;
      }
      if (event.deltaY > 0) {
        scrollEngagedRef.current = true;
        tryAutoLoad();
      }
    };

    const onTouchStart = (event: TouchEvent) => {
      touchStartYRef.current = event.touches[0]?.clientY ?? null;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (Date.now() - resetAtRef.current < RESET_SCROLL_SETTLE_MS) {
        return;
      }
      const currentY = event.touches[0]?.clientY;
      if (
        touchStartYRef.current !== null &&
        typeof currentY === 'number' &&
        touchStartYRef.current - currentY > 8
      ) {
        scrollEngagedRef.current = true;
        tryAutoLoad();
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
    };
  }, [tryAutoLoad]);

  // Observe bottom sentinel to append the next 5 items as user scrolls
  useEffect(() => {
    if (!sentinelNode || typeof IntersectionObserver === 'undefined') {
      isSentinelVisibleRef.current = false;
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isSentinelVisibleRef.current = entry.isIntersecting;
        if (entry.isIntersecting) {
          tryAutoLoad();
        }
      },
      {
        rootMargin: '120px 0px',
        threshold: 0.01,
      }
    );

    observer.observe(sentinelNode);
    return () => observer.disconnect();
  }, [sentinelNode, visibleCount, windowResult.totalCount, tryAutoLoad]);

  return {
    ...windowResult,
    batchSize: safeBatch,
    sentinelRef: setSentinelNode,
    loadMore,
    reset,
  };
}
