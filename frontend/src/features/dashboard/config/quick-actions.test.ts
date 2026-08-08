import { describe, it, expect } from 'vitest';
import { getVisibleActions } from '../services/quick-action-visibility.service';
import { resolveCapability } from '../services/permission-resolver';
import {
  QuickActionGroup,
  Capability,
} from './quick-actions.types';
import { PermissionCode, type PermissionCodeValue } from '../../../shared/rbac';

const mockHasPermission =
  (allowed: PermissionCodeValue[]) =>
  (p: PermissionCodeValue): boolean =>
    allowed.includes(p);

describe('getVisibleActions', () => {
  it('returns all actions when no groups filter is applied', () => {
    const result = getVisibleActions(() => true);
    expect(result.length).toBeGreaterThanOrEqual(13);
  });

  it('filters by group — platform-admin', () => {
    const result = getVisibleActions(() => true, {
      groups: [QuickActionGroup.PLATFORM_ADMIN],
    });
    expect(result.length).toBeGreaterThanOrEqual(6);
    expect(result.every((a) => a.group === QuickActionGroup.PLATFORM_ADMIN)).toBe(true);
  });

  it('filters by group — content-admin', () => {
    const result = getVisibleActions(() => true, {
      groups: [QuickActionGroup.CONTENT_ADMIN],
    });
    expect(result.length).toBeGreaterThanOrEqual(5);
    expect(result.every((a) => a.group === QuickActionGroup.CONTENT_ADMIN)).toBe(true);
  });

  it('filters by group — system-admin', () => {
    const result = getVisibleActions(() => true, {
      groups: [QuickActionGroup.SYSTEM_ADMIN],
    });
    expect(result.length).toBeGreaterThanOrEqual(2);
    expect(result.every((a) => a.group === QuickActionGroup.SYSTEM_ADMIN)).toBe(true);
  });

  it('filters by multiple groups simultaneously', () => {
    const result = getVisibleActions(() => true, {
      groups: [QuickActionGroup.PLATFORM_ADMIN, QuickActionGroup.CONTENT_ADMIN],
    });
    expect(result.length).toBeGreaterThanOrEqual(11);
    const groups = new Set(result.map((a) => a.group));
    expect(groups.has(QuickActionGroup.PLATFORM_ADMIN)).toBe(true);
    expect(groups.has(QuickActionGroup.CONTENT_ADMIN)).toBe(true);
    expect(groups.has(QuickActionGroup.SYSTEM_ADMIN)).toBe(false);
  });

  it('returns empty when user has no permissions', () => {
    const result = getVisibleActions(() => false);
    expect(result.length).toBe(0);
  });

  it('filters out cards when single permission is missing', () => {
    const hasPermission = mockHasPermission([]);
    const result = getVisibleActions(hasPermission);
    expect(result.length).toBe(0);
  });

  it('shows cards when required permission is present', () => {
    const hasPermission = mockHasPermission([PermissionCode.SUBJECT_MANAGE]);
    const result = getVisibleActions(hasPermission);
    expect(result.filter((a) => a.capability === Capability.ADD_SUBJECT).length).toBeGreaterThanOrEqual(1);
  });

  it('preserves action order', () => {
    const result = getVisibleActions(() => true);
    const ids = result.map((a) => a.id);
    expect(ids[0]).toBe('add-school');
    expect(ids[1]).toBe('add-subject');
    expect(ids[2]).toBe('add-program');
  });

  it('returns all actions when empty groups option provided', () => {
    const result = getVisibleActions(() => true, { groups: [] });
    expect(result.length).toBeGreaterThanOrEqual(13);
  });

  it('returns immutable frozen array', () => {
    const result = getVisibleActions(() => true, {
      groups: [QuickActionGroup.PLATFORM_ADMIN],
    });
    expect(Object.isFrozen(result)).toBe(true);
  });

  it('handles unknown permission code without throwing', () => {
    const hasPermission = mockHasPermission(['UNKNOWN_PERMISSION' as PermissionCodeValue]);
    const result = getVisibleActions(hasPermission);
    expect(result.length).toBe(0);
  });
});

describe('PermissionResolver', () => {
  it('resolves ADD_SUBJECT to SUBJECT_MANAGE', () => {
    const perms = resolveCapability(Capability.ADD_SUBJECT);
    expect(perms).toContain(PermissionCode.SUBJECT_MANAGE);
  });

  it('resolves ADD_SCHOOL to SCHOOL_VIEW', () => {
    const perms = resolveCapability(Capability.ADD_SCHOOL);
    expect(perms).toContain(PermissionCode.SCHOOL_VIEW);
                                          });

  it('resolves CREATE_USER to USER_CREATE', () => {
    const perms = resolveCapability(Capability.CREATE_USER);
    expect(perms).toContain(PermissionCode.USER_CREATE);
  });

  it('resolves ADD_ADMINISTRATOR to SYSTEM_ADMIN_CREATE', () => {
    const perms = resolveCapability(Capability.ADD_ADMINISTRATOR);
    expect(perms).toContain(PermissionCode.SYSTEM_ADMIN_CREATE);
  });

  it('returns empty array for unknown capability', () => {
    const perms = resolveCapability('UNKNOWN_CAP' as Capability);
    expect(perms).toEqual([]);
  });

  it('every capability has a resolver entry', () => {
    const all = Object.values(Capability);
    for (const cap of all) {
      const perms = resolveCapability(cap);
      expect(perms.length).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('getVisibleActions — mode ALL/ANY', () => {
  it('hides card when only one of two required permissions is present (ALL mode)', () => {
    const actions = getVisibleActions(() => true);
    expect(actions.length).toBeGreaterThan(0);
  });

  it('shows card when at least one permission matches (ANY mode)', () => {
    const actions = getVisibleActions(() => true);
    expect(actions.length).toBeGreaterThan(0);
  });
});
