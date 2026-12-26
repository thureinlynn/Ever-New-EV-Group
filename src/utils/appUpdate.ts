export const AUTO_RELOAD_STORAGE_KEY = 'evernew_ev_last_reload_v1';
export const DEFAULT_RELOAD_COOLDOWN_MS = 20_000;
export const CACHE_BUST_QUERY_PARAM = '__ev_v';

interface ReloadGuardRecord {
  buildId: string;
  atMs: number;
}

export function getRunningBuildId(): string {
  try {
    return typeof __APP_BUILD_ID__ === 'string' && __APP_BUILD_ID__.trim()
      ? __APP_BUILD_ID__.trim()
      : 'dev';
  } catch {
    return 'dev';
  }
}

export function isNewerBuildAvailable(
  runningBuildId: string,
  remoteBuildId: string | null | undefined
): boolean {
  if (!remoteBuildId || typeof remoteBuildId !== 'string') return false;
  const cleanRunning = runningBuildId.trim();
  const cleanRemote = remoteBuildId.trim();
  if (!cleanRemote || cleanRunning === 'dev') return false;
  return cleanRemote !== cleanRunning;
}

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const msg =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? `${error.name} ${error.message}`
        : String(error);
  const lower = msg.toLowerCase();
  return (
    lower.includes('chunkloaderror') ||
    lower.includes('loading chunk') ||
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('unable to preload css')
  );
}

export function shouldAttemptAutoReload(
  lastReloadedBuildId: string | null,
  targetBuildId: string,
  nowMs: number,
  lastReloadAtMs: number | null,
  cooldownMs: number = DEFAULT_RELOAD_COOLDOWN_MS
): boolean {
  const cleanTarget = targetBuildId.trim();
  if (!cleanTarget) return false;
  if (lastReloadAtMs !== null && nowMs - lastReloadAtMs < cooldownMs) {
    return false;
  }
  if (lastReloadedBuildId && lastReloadedBuildId === cleanTarget) {
    return false;
  }
  return true;
}

export function buildCacheBustedUrl(href: string, buildId: string): string {
  const cleanId = buildId.trim() || String(Date.now());
  try {
    const url = new URL(href);
    url.searchParams.set(CACHE_BUST_QUERY_PARAM, cleanId);
    return url.toString();
  } catch {
    const hashIdx = href.indexOf('#');
    const hash = hashIdx >= 0 ? href.slice(hashIdx) : '';
    const base = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}${CACHE_BUST_QUERY_PARAM}=${encodeURIComponent(cleanId)}${hash}`;
  }
}

export function readReloadGuard(): ReloadGuardRecord | null {
  try {
    const raw = window.sessionStorage.getItem(AUTO_RELOAD_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ReloadGuardRecord>;
    if (typeof parsed.buildId === 'string' && typeof parsed.atMs === 'number') {
      return { buildId: parsed.buildId, atMs: parsed.atMs };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeReloadGuard(buildId: string, atMs: number = Date.now()): void {
  try {
    const payload: ReloadGuardRecord = { buildId, atMs };
    window.sessionStorage.setItem(AUTO_RELOAD_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage restriction errors
  }
}

export function clearCacheBustParamFromAddressBar(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(CACHE_BUST_QUERY_PARAM)) return;
    url.searchParams.delete(CACHE_BUST_QUERY_PARAM);
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  } catch {
    // Ignore in restricted environments
  }
}

export async function fetchRemoteBuildId(): Promise<string | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    const data = (await res.json()) as { buildId?: unknown };
    return typeof data.buildId === 'string' && data.buildId.trim() ? data.buildId.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Unregisters stale service workers and clears app Cache Storage entries
 * while keeping localStorage (user session, language, theme, saved preferences) intact.
 */
export async function forceRefreshToLatestVersion(targetBuildId?: string): Promise<void> {
  const stamp = targetBuildId?.trim() || String(Date.now());
  writeReloadGuard(stamp, Date.now());

  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map(async (reg) => {
          try {
            await reg.update();
          } catch {
            // Continue clearing registration
          }
          try {
            await reg.unregister();
          } catch {
            // Ignore errors
          }
        })
      );
    }
  } catch {
    // Ignore SW API errors
  }

  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    // Ignore Cache Storage errors
  }

  window.location.replace(buildCacheBustedUrl(window.location.href, stamp));
}
