import { describe, it, expect } from 'vitest';
import { roleKey } from './account-sections.helpers';
import { Role } from '../../../shared/types/rbac';

describe('roleKey', () => {
  it('returns SYSTEM_ADMIN for "SYSTEM_ADMIN" string', () => {
    expect(roleKey('SYSTEM_ADMIN')).toBe(Role.SYSTEM_ADMIN);
  });

  it('returns STUDENT for "STUDENT" string', () => {
    expect(roleKey('STUDENT')).toBe(Role.STUDENT);
  });

  it('returns TEACHER for "TEACHER" string', () => {
    expect(roleKey('TEACHER')).toBe(Role.TEACHER);
  });

  it('returns null for null', () => {
    expect(roleKey(null)).toBeNull();
  });

  it('returns null for undefined', () => {
    expect(roleKey(undefined)).toBeNull();
  });

  it('returns null for empty string', () => {
    expect(roleKey('')).toBeNull();
  });

  it('returns null for unknown role', () => {
    expect(roleKey('GHOST_ROLE')).toBeNull();
  });

  it('returns null for lowercase version of a valid role', () => {
    // The contract is case-sensitive: lowercase variants are NOT
    // recognized to avoid ambiguous fallback. SYSTEM_ADMIN must be
    // returned by the backend in its canonical uppercase form.
    expect(roleKey('system_admin')).toBeNull();
    expect(roleKey('student')).toBeNull();
  });

  // REGRESSION GUARDS — these are the bugs we are fixing.
  it('NEVER returns STUDENT as a fallback (regression)', () => {
    expect(roleKey(null)).not.toBe(Role.STUDENT);
    expect(roleKey(undefined)).not.toBe(Role.STUDENT);
    expect(roleKey('')).not.toBe(Role.STUDENT);
    expect(roleKey('NOT_A_ROLE')).not.toBe(Role.STUDENT);
  });

  it('NEVER returns any default role for SYSTEM_ADMIN with no primaryRole', () => {
    // SYSTEM_ADMIN can have a null primaryRole (only `roles: ['SYSTEM_ADMIN']`
    // is guaranteed). The function MUST return null, not STUDENT.
    expect(roleKey(null)).toBeNull();
  });
});
