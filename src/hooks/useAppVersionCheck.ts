import { useCallback, useEffect, useState } from 'react';
import {
  fetchRemoteBuildId,
  forceRefreshToLatestVersion,
  getRunningBuildId,
  isNewerBuildAvailable,
} from '../utils/appUpdate';

export type VersionCheckResult = 'idle' | 'up-to-date' | 'update-available' | 'offline';

const VERSION_CHECK_INTERVAL_MS = 3 * 60 * 1000;

export function useAppVersionCheck() {
  const buildId = getRunningBuildId();
  const [remoteBuildId, setRemoteBuildId] = useState<string | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [checkResult, setCheckResult] = useState<VersionCheckResult>('idle');

  const checkForUpdate = useCallback(
    async (options?: { manual?: boolean }) => {
      if (typeof window === 'undefined') return false;
      if (!navigator.onLine) {
        if (options?.manual) setCheckResult('offline');
        return false;
      }

      setIsChecking(true);
      try {
        // Ask any active service worker to re-check sw.js too.
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((reg) => reg.update().catch(() => {})));
        }

        const latest = await fetchRemoteBuildId();
        if (latest && isNewerBuildAvailable(buildId, latest)) {
          setRemoteBuildId(latest);
          setUpdateAvailable(true);
          setCheckResult('update-available');
          return true;
        }

        if (options?.manual) {
          setCheckResult('up-to-date');
        }
        return false;
      } finally {
        setIsChecking(false);
      }
    },
    [buildId]
  );

  const applyUpdate = useCallback(async () => {
    setIsUpdating(true);
    await forceRefreshToLatestVersion(remoteBuildId ?? undefined);
  }, [remoteBuildId]);

  useEffect(() => {
    if (buildId === 'dev') return;

    // Initial check shortly after mount so first paint stays snappy.
    const bootTimer = window.setTimeout(() => {
      void checkForUpdate();
    }, 1500);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate();
      }
    }, VERSION_CHECK_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate();
      }
    };
    const onFocus = () => void checkForUpdate();
    const onOnline = () => void checkForUpdate();
    const onSwReady = () => {
      setUpdateAvailable(true);
      setCheckResult('update-available');
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    window.addEventListener('evernew:sw-update-ready', onSwReady);

    return () => {
      window.clearTimeout(bootTimer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('evernew:sw-update-ready', onSwReady);
    };
  }, [buildId, checkForUpdate]);

  return {
    buildId,
    remoteBuildId,
    updateAvailable,
    isChecking,
    isUpdating,
    checkResult,
    checkForUpdate,
    applyUpdate,
  };
}
