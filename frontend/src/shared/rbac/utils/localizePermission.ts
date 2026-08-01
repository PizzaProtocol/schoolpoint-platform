import type { PermissionCode } from '../constants/permission-codes';

const KEY_PREFIX = 'permissions.';
const DISPLAY_NAME_SUFFIX = '.displayName';
const DESCRIPTION_SUFFIX = '.description';

function resolveTranslation(
  t: (key: string) => string,
  code: PermissionCode | string,
  suffix: string,
  fallback: string,
): string {
  if (!code) return fallback;

  const key = `${KEY_PREFIX}${code}${suffix}`;
  const localized = t(key);

  if (localized !== key && localized.length > 0) {
    return localized;
  }

  return fallback || code;
}

export function getLocalizedPermissionDisplayName(
  t: (key: string) => string,
  code: PermissionCode | string,
  fallback: string,
): string {
  return resolveTranslation(t, code, DISPLAY_NAME_SUFFIX, fallback || code);
}

export function getLocalizedPermissionDescription(
  t: (key: string) => string,
  code: PermissionCode | string,
  fallback: string,
): string {
  return resolveTranslation(t, code, DESCRIPTION_SUFFIX, fallback || code);
}
