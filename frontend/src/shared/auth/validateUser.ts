import type { Gender, User, UserStatus } from '../types';
import { Role } from '../types/rbac';
import { WorkspaceId } from '../navigation/workspaces/WorkspaceId';
import type { PermissionCodeValue } from '../rbac/constants/permission-codes';
import {
  isPlainObject,
  validateBoolean,
  validateFiniteNumber,
  validateEnum,
  validateNonEmptyString,
  validateOptionalString,
  validateTrimmedString,
  validateNullableEmail,
  validateISODateString,
  validateArray,
  validateNoDuplicates,
  ValidationError,
} from '../core/validation';

const VALID_ROLES = new Set(Object.values(Role));
const VALID_USER_STATUSES = new Set<UserStatus>(['ACTIVE', 'PENDING_EMAIL_VERIFICATION', 'BLOCKED', 'DELETED']);
const VALID_GENDERS = new Set<Gender>(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']);
const VALID_WORKSPACE_IDS = new Set(Object.values(WorkspaceId));

const ALLOWED_USER_FIELDS = new Set<string>([
  'id', 'username', 'displayName', 'email',
  'primaryRole', 'primaryRoleTitle',
  'roles', 'permissions', 'defaultWorkspace',
  'activeWorkspace', 'activeWorkspaceTitle',
  'organizationName', 'userStatus',
  'status', 'mustChangePassword', 'emailVerified',
  'lastLoginAt', 'createdAt', 'avatarUrl', 'gender', 'emailVerifiedAt',
]);

function validateEnumArray<T>(raw: unknown, validSet: Set<T>, field: string, typeName: string): T[] {
  const arr = validateArray(raw, field);
  const result: T[] = [];
  for (let i = 0; i < arr.length; i++) {
    const elem: unknown = arr[i];
    if (!validSet.has(elem as T)) {
      throw new ValidationError(
        `Validation failed: "${field}[${i}]" must be a valid ${typeName}, got ${
          elem === null ? 'null' : elem === undefined ? 'undefined' : typeof elem === 'string' ? `"${elem}"` : String(elem)
        }`,
      );
    }
    result.push(elem as T);
  }
  validateNoDuplicates(result, field, typeName);
  return result;
}

function validateOptionalGender(raw: unknown, field: string): Gender | undefined {
  if (raw === undefined || raw === null) return undefined;
  return validateEnum<Gender>(raw, VALID_GENDERS, field);
}

function validateRoleField(raw: unknown, field: string): Role {
  return validateEnum<Role>(raw, VALID_ROLES, field);
}

function validateRolesArray(raw: unknown, field: string): Role[] {
  return validateEnumArray<Role>(raw, VALID_ROLES, field, 'Role');
}

function validateWorkspace(raw: unknown, field: string): WorkspaceId {
  return validateEnum(raw, VALID_WORKSPACE_IDS, field);
}

/**
 * Validates an array of permission codes.
 *
 * Structural validation only: elements must be non-empty strings and
 * duplicates are rejected. Membership in the frontend permission catalog
 * is intentionally NOT required — the backend can legitimately return
 * legacy/deprecated codes (still active in the database but absent from
 * `PermissionCode.java`, e.g. `ADMIN_WORKSPACE`, `SETTINGS_MANAGE`).
 * Rejecting such payloads would break login for any user whose role
 * carries a legacy permission.
 */
function validatePermissionsArray(raw: unknown, field: string): PermissionCodeValue[] {
  const arr = validateArray(raw, field);
  const result: string[] = [];
  for (let i = 0; i < arr.length; i++) {
    const elem = arr[i];
    if (typeof elem !== 'string' || elem.length === 0) {
      throw new ValidationError(
        `Validation failed: "${field}[${i}]" must be a non-empty string, got ${
          elem === null ? 'null' : elem === undefined ? 'undefined' : typeof elem === 'string' ? `"${elem}"` : String(elem)
        }`,
      );
    }
    result.push(elem);
  }
  validateNoDuplicates(result, field, 'PermissionCode');
  return result as PermissionCodeValue[];
}

function validateOptionalWorkspace(raw: unknown, field: string): WorkspaceId | undefined {
  if (raw === undefined || raw === null) return undefined;
  return validateEnum(raw, VALID_WORKSPACE_IDS, field);
}

function validateStatusField(raw: unknown, field: string): UserStatus {
  return validateEnum<UserStatus>(raw, VALID_USER_STATUSES, field);
}

function requireProperty(raw: Record<string, unknown>, key: string): void {
  if (!(key in raw)) {
    throw new ValidationError(
      `Validation failed: "${key}" is required, got undefined (missing property)`,
    );
  }
}

function validateField<K extends keyof User, T>(
  key: K,
  raw: unknown,
  validator: (raw: unknown, field: string) => T,
): T {
  return validator(raw, key);
}

/**
 * Validates an unknown payload as a complete User object.
 * Fail-closed, pure, optimized.
 *
 * Every required field is type-checked, array contents are validated
 * element-by-element (including duplicate detection), and the return
 * value is a freshly constructed User (never a direct cast of the
 * original reference). Throws `ValidationError` on the first
 * failure, and on any unexpected fields (security: fail-closed).
 */
export function validateUser(raw: unknown): User {
  if (!isPlainObject(raw)) {
    throw new ValidationError('Invalid user payload: expected a non-null plain object');
  }

  const o = raw as Record<string, unknown>;

  for (const key of Object.keys(o)) {
    if (!ALLOWED_USER_FIELDS.has(key)) {
      throw new ValidationError(`Invalid user payload: unexpected field "${key}"`);
    }
  }

  // — Required, nullable fields: property MUST exist, value may be null —
  requireProperty(o, 'email');
  requireProperty(o, 'primaryRole');

  // — Required, non-nullable fields (validators will throw on null/undefined) —
  const id        = validateField('id', o.id, validateFiniteNumber);
  const username  = validateField('username', o.username, validateTrimmedString);
  const displayName = validateField('displayName', o.displayName, validateNonEmptyString);
  const roles     = validateField('roles', o.roles, validateRolesArray);
  const permissions = validateField('permissions', o.permissions, validatePermissionsArray);
  const defaultWorkspace = validateField('defaultWorkspace', o.defaultWorkspace, validateWorkspace);
  const status    = validateField('status', o.status, validateStatusField);
  const mustChangePassword = validateField('mustChangePassword', o.mustChangePassword, validateBoolean);
  const emailVerified = validateField('emailVerified', o.emailVerified, validateBoolean);

  // — Required, nullable —
  const email = validateField('email', o.email, validateNullableEmail);
  const primaryRole = o.primaryRole === null
    ? null
    : validateField('primaryRole', o.primaryRole, validateRoleField);

  // — Optional fields (may be absent or null) —
  const primaryRoleTitle = validateField('primaryRoleTitle', o.primaryRoleTitle, validateOptionalString);
  const activeWorkspace = validateField('activeWorkspace', o.activeWorkspace, validateOptionalWorkspace);
  const activeWorkspaceTitle = validateField('activeWorkspaceTitle', o.activeWorkspaceTitle, validateOptionalString);
  const organizationName = validateField('organizationName', o.organizationName, validateOptionalString);
  const lastLoginAt = validateField('lastLoginAt', o.lastLoginAt, validateISODateString);
  const createdAt = validateField('createdAt', o.createdAt, validateISODateString);
  const avatarUrl = validateField('avatarUrl', o.avatarUrl, validateOptionalString);
  const emailVerifiedAt = validateField('emailVerifiedAt', o.emailVerifiedAt, validateISODateString);

  const userStatus = o.userStatus == null
    ? undefined
    : validateField('userStatus', o.userStatus, validateOptionalString);

  const gender: User['gender'] = validateField('gender', o.gender, validateOptionalGender);

  return {
    id, username, displayName, email,
    primaryRole, primaryRoleTitle,
    roles, permissions, defaultWorkspace,
    status, mustChangePassword, emailVerified, emailVerifiedAt,
    activeWorkspace, activeWorkspaceTitle,
    organizationName, userStatus,
    lastLoginAt, createdAt, avatarUrl, gender,
  };
}
