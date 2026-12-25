import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface RelatedApplication {
  platform?: string;
  url?: string;
  id?: string;
}

const PWA_INSTALLED_KEY = 'evernew_ev_pwa_installed_v1';

function isRunningAsInstalledApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      document.referrer.startsWith('android-app://')
    );
  } catch {
    return false;
  }
}

function detectDisplayModeInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  if (isRunningAsInstalledApp()) return true;
  try {
    return window.localStorage.getItem(PWA_INSTALLED_KEY) === '1';
  } catch {
    return false;
  }
}

function markInstalledPersisted(): void {
  try {
    window.localStorage.setItem(PWA_INSTALLED_KEY, '1');
  } catch {
    // Ignore storage errors gracefully
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  // Synchronously initialize so installed PWAs never flash the install banner on first paint
  const [isInstalled, setIsInstalled] = useState<boolean>(() =>
    detectDisplayModeInstalled()
  );
  const [isIOS, setIsIOS] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
  });

  useEffect(() => {
    let active = true;

    const standalone = detectDisplayModeInstalled();
    if (standalone) {
      setIsInstalled(true);
      markInstalledPersisted();
    }

    // Chromium API: detect installed PWA even when opened in a regular browser tab
    const nav = window.navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<RelatedApplication[]>;
    };
    if (typeof nav.getInstalledRelatedApps === 'function') {
      void nav
        .getInstalledRelatedApps()
        .then((apps) => {
          if (active && Array.isArray(apps) && apps.length > 0) {
            setIsInstalled(true);
            markInstalledPersisted();
            setDeferredPrompt(null);
          }
        })
        .catch(() => {
          // Unsupported or blocked in this context
        });
    }

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const standaloneMq = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsInstalled(true);
        markInstalledPersisted();
        setDeferredPrompt(null);
      }
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      // Only ignore if currently running inside an installed app window;
      // if opened in a browser tab after uninstalling, let Install appear again.
      if (isRunningAsInstalledApp()) return;
      try {
        window.localStorage.removeItem(PWA_INSTALLED_KEY);
      } catch {
        // Ignore storage error
      }
      setIsInstalled(false);
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      markInstalledPersisted();
      setDeferredPrompt(null);
    };

    standaloneMq.addEventListener('change', handleDisplayModeChange);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      active = false;
      standaloneMq.removeEventListener('change', handleDisplayModeChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      markInstalledPersisted();
      setDeferredPrompt(null);
    }
    return outcome;
  };

  return {
    isInstallable: !!deferredPrompt && !isInstalled,
    isInstalled,
    isIOS,
    install,
  };
}
