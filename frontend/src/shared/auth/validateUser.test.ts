import { describe, it, expect } from 'vitest';
import { validateUser } from './validateUser';
import type { User } from '../types';
import { PermissionCode } from '../rbac';

function baseUser(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    username: 'admin',
    displayName: 'System Administrator',
    email: 'admin@x.com',
    primaryRole: 'SYSTEM_ADMIN',
    roles: ['SYSTEM_ADMIN'],
    permissions: [PermissionCode.DASHBOARD_VIEW],
    defaultWorkspace: 'system',
    status: 'ACTIVE',
    mustChangePassword: false,
    emailVerified: true,
    ...overrides,
  };
}

describe('validateUser permissions', () => {
  it('accepts legacy/deprecated permission codes present in the DB but not in the catalog', () => {
    // validateUser takes an unknown wire payload and intentionally tolerates
    // legacy codes (see validatePermissionsArray), so the payload is built at
    // the raw level: User.permissions is deliberately typed as catalog-only.
    const result = validateUser({
      ...baseUser(),
      permissions: [
        PermissionCode.DASHBOARD_VIEW,
        'ADMIN_WORKSPACE',
        'SETTINGS_MANAGE',
        'USER_VERIFY_EMAIL',
      ],
    });
    expect(result.permissions).toContain('ADMIN_WORKSPACE');
    expect(result.permissions).toContain('SETTINGS_MANAGE');
  });

  it('rejects a permissions array with duplicate codes', () => {
    const user = baseUser({
      permissions: [PermissionCode.DASHBOARD_VIEW, PermissionCode.DASHBOARD_VIEW],
    });
    expect(() => validateUser(user)).toThrow(/duplicate/i);
  });

  it('rejects a permissions array with non-string elements', () => {
    const user = baseUser({
      permissions: [PermissionCode.DASHBOARD_VIEW, 42 as never],
    });
    expect(() => validateUser(user)).toThrow();
  });
});