import { describe, it, expect } from 'vitest';
import { Role } from '../types/rbac';
import { hasRole, hasAnyRole, hasAllRoles } from './authorization';

describe('hasRole', () => {
  it('returns true when the role is present', () => {
    expect(hasRole([Role.ADMINISTRATOR], Role.ADMINISTRATOR)).toBe(true);
  });

  it('returns false when the role is absent', () => {
    expect(hasRole([Role.STUDENT], Role.ADMINISTRATOR)).toBe(false);
  });

  it('returns false for empty roles', () => {
    expect(hasRole([], Role.STUDENT)).toBe(false);
  });
});

describe('hasAnyRole', () => {
  it('returns true when at least one role matches', () => {
    expect(hasAnyRole([Role.STUDENT, Role.TEACHER], [Role.TEACHER, Role.ADMINISTRATOR])).toBe(true);
  });

  it('returns false when no role matches', () => {
    expect(hasAnyRole([Role.STUDENT], [Role.ADMINISTRATOR, Role.SYSTEM_ADMIN])).toBe(false);
  });

  it('returns false for empty allowed list', () => {
    expect(hasAnyRole([Role.STUDENT], [])).toBe(false);
  });

  it('returns false for empty roles', () => {
    expect(hasAnyRole([], [Role.STUDENT])).toBe(false);
  });
});

describe('hasAllRoles', () => {
  it('returns true when all required roles are present', () => {
    expect(hasAllRoles([Role.STUDENT, Role.TEACHER], [Role.STUDENT, Role.TEACHER])).toBe(true);
  });

  it('returns false when any required role is missing', () => {
    expect(hasAllRoles([Role.STUDENT], [Role.STUDENT, Role.TEACHER])).toBe(false);
  });

  it('returns true for empty required list', () => {
    expect(hasAllRoles([Role.STUDENT], [])).toBe(true);
  });

  it('returns false for empty roles with required', () => {
    expect(hasAllRoles([], [Role.STUDENT])).toBe(false);
  });
});
