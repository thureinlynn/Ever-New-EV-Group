export const PRIMARY_OWNER_EMAIL = 'evernewev.app@gmail.com';
export const DEFAULT_USER_AVATAR_URL = '/default-avatar.svg';

const LEGACY_DICEBEAR_PREFIX = 'https://api.dicebear.com/11.x/thumbs/';

export function resolveProfileAvatarUrl(photoUrl?: string | null): string {
  const trimmed = photoUrl?.trim();
  if (!trimmed || trimmed.startsWith(LEGACY_DICEBEAR_PREFIX)) {
    return DEFAULT_USER_AVATAR_URL;
  }
  return trimmed;
}
