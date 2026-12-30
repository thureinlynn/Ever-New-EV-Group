export function normalizeFirebaseEnvValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function resolveFirestoreDatabaseId(raw: unknown): string | undefined {
  const cleaned = normalizeFirebaseEnvValue(raw);
  if (!cleaned) return undefined;
  const lower = cleaned.toLowerCase();
  if (lower === '(default)' || lower === 'default') return undefined;
  if (cleaned.startsWith('G-')) return undefined;
  return cleaned;
}

export function isFirestoreOfflineOrUnavailableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    const text = String(error ?? '').toLowerCase();
    return text.includes('client is offline') || text.includes('could not reach cloud firestore');
  }
  const code = String((error as { code?: unknown }).code ?? '').toLowerCase();
  if (code === 'unavailable' || code === 'deadline-exceeded') {
    return true;
  }
  const message = String((error as { message?: unknown }).message ?? '').toLowerCase();
  return (
    message.includes('client is offline') ||
    message.includes('could not reach cloud firestore') ||
    message.includes('unavailable')
  );
}
