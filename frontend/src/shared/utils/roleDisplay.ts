import { Role } from '../types/rbac';

const ROLE_LABEL_KEYS: Record<string, string> = {
  [Role.SYSTEM_ADMIN]: 'roles.SYSTEM_ADMIN',
  [Role.ADMINISTRATOR]: 'roles.ADMINISTRATOR',
  [Role.CONTENT_MANAGER]: 'roles.CONTENT_MANAGER',
  [Role.TEACHER]: 'roles.TEACHER',
  [Role.STUDENT]: 'roles.STUDENT',
  [Role.PARENT]: 'roles.PARENT',
};

export function formatRole(roleCode: string): string {
  return roleCode
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function roleDisplayName(
  roleCode: string,
  t: ((key: string) => string) | null,
): string {
  if (t) {
    const key = ROLE_LABEL_KEYS[roleCode];
    if (key) return t(key);
  }
  return formatRole(roleCode);
}
