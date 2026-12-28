import type { AdminAccount, UserProfile } from '../types';

export function sanitizeInitialSession(
  session: UserProfile | null,
  isCloudEnabled: boolean
): UserProfile | null {
  if (!session) return null;
  if (!session.email?.trim() || !session.uid?.trim()) return null;
  if (isCloudEnabled && session.provider === 'demo') {
    return null;
  }
  return session;
}

export function resolveIsAdminUser(params: {
  currentUser: UserProfile | null;
  admins: AdminAccount[];
  isCloudEnabled: boolean;
  cloudAdminsSynced: boolean;
  primaryOwnerEmail: string;
}): boolean {
  const { currentUser, admins, isCloudEnabled, cloudAdminsSynced, primaryOwnerEmail } = params;
  if (!currentUser) return false;
  const emailLower = currentUser.email.trim().toLowerCase();
  const ownerLower = primaryOwnerEmail.trim().toLowerCase();

  if (currentUser.role === 'driver') return false;

  if (isCloudEnabled) {
    if (currentUser.provider === 'demo') return false;
    if (emailLower === ownerLower) return true;

    const hasCloudRole = currentUser.role === 'owner' || currentUser.role === 'admin';
    if (!hasCloudRole) return false;

    if (cloudAdminsSynced) {
      return admins.some((a) => a.active && a.email.trim().toLowerCase() === emailLower);
    }
    return true;
  }

  if (emailLower === ownerLower) return true;
  return admins.some((a) => a.active && a.email.trim().toLowerCase() === emailLower);
}

/**
 * Ensures real-time role-scoped Firestore listeners only attach after Firebase Auth
 * finishes restoring the matching user session (prevents silent no-op listeners on reload).
 */
export function shouldAttachCloudListeners(params: {
  isCloudEnabled: boolean;
  currentUser: UserProfile | null;
  firebaseAuthUid: string | null;
}): boolean {
  const { isCloudEnabled, currentUser, firebaseAuthUid } = params;
  if (!isCloudEnabled || !currentUser || currentUser.provider === 'demo') {
    return false;
  }
  return Boolean(firebaseAuthUid) && firebaseAuthUid === currentUser.uid;
}

