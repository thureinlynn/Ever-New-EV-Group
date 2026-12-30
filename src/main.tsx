import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {
  clearCacheBustParamFromAddressBar,
  fetchRemoteBuildId,
  forceRefreshToLatestVersion,
  getRunningBuildId,
  isChunkLoadError,
  readReloadGuard,
  shouldAttemptAutoReload,
} from './utils/appUpdate';

// Strip one-time cache-bust param (__ev_v) after reload so URLs stay clean.
clearCacheBustParamFromAddressBar();

const runningBuildId = getRunningBuildId();

async function triggerGuardedUpdateReload(reasonBuildId?: string): Promise<void> {
  const remoteId = reasonBuildId ?? (await fetchRemoteBuildId()) ?? 'update';
  const guard = readReloadGuard();
  if (
    !shouldAttemptAutoReload(
      guard?.buildId ?? null,
      remoteId,
      Date.now(),
      guard?.atMs ?? null
    )
  ) {
    return;
  }
  await forceRefreshToLatestVersion(remoteId);
}

// Recover automatically when an older open tab requests a deleted lazy-loaded chunk hash after deploy.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  void triggerGuardedUpdateReload();
});

window.addEventListener('unhandledrejection', (event) => {
  if (isChunkLoadError(event.reason)) {
    event.preventDefault();
    void triggerGuardedUpdateReload();
  }
});

createRoot(document.getElementById('root')!).render(<App />);

// Register PWA service worker immediately in production with aggressive freshness checks.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const hadControllerAtBoot = Boolean(navigator.serviceWorker.controller);
  let controllerReloadTriggered = false;

  // Reload automatically when a newer Service Worker takes over an already-controlled tab.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadControllerAtBoot || controllerReloadTriggered) return;
    controllerReloadTriggered = true;
    void triggerGuardedUpdateReload();
  });

  void import('virtual:pwa-register').then(({ registerSW }) => {
    const UPDATE_INTERVAL_MS = 3 * 60 * 1000;

    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;

        const checkUpdate = () => {
          if (navigator.onLine) {
            void registration.update().catch(() => {});
          }
        };

        // Check immediately on boot, periodically while visible, and on every resume/focus/reconnect.
        checkUpdate();
        window.setInterval(() => {
          if (document.visibilityState === 'visible') {
            checkUpdate();
          }
        }, UPDATE_INTERVAL_MS);

        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            checkUpdate();
          }
        });
        window.addEventListener('focus', checkUpdate);
        window.addEventListener('online', checkUpdate);
      },
      onNeedRefresh() {
        // Dispatch event so UI can display an update banner or apply update smoothly.
        window.dispatchEvent(
          new CustomEvent('evernew:sw-update-ready', {
            detail: { runningBuildId },
          })
        );
      },
    });
  });
} else if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  void navigator.serviceWorker
    .getRegistrations()
    .then((regs) => Promise.all(regs.map((r) => r.unregister())))
    .catch(() => {});
  if ('caches' in window) {
    void caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .catch(() => {});
  }
}
