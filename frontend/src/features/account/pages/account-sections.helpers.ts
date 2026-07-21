import { Role } from '../../../shared/types/rbac';

const ALL_ROLES: readonly string[] = Object.values(Role);

/**
 * Resolve a role string (e.g. from `User.primaryRole`) into a `Role`
 * enum value.
 *
 * Returns `null` when the input is missing, malformed, or does not map
 * to a known role. The caller MUST handle `null` — typically by
 * rendering a "no role" indicator (see `roles.UNASSIGNED` i18n key).
 *
 * Historical note: this helper previously fell back to `Role.STUDENT`
 * for any unrecognized value. That fallback was a bug because it caused
 * SYSTEM_ADMIN to display as "Student" whenever the backend did not
 * return a `primaryRole` (e.g. on the canonical /identity/me response,
 * where the user has `roles: ['SYSTEM_ADMIN']` but no `primaryRole`).
 * The frontend must NEVER lie about the user's role to satisfy a
 * missing field.
 */
export const roleKey = (role: string | null | undefined): Role | null => {
  if (!role) return null;
  if (!(ALL_ROLES as readonly string[]).includes(role)) return null;
  return role as Role;
};
