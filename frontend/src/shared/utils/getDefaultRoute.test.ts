import { describe, it, expect } from 'vitest';
import { getDefaultRoute } from './getDefaultRoute';
import { ROUTES, WORKSPACE_HOME_ROUTES } from '../../app/router/routes';
import { Role } from '../types/rbac';

function makeUser(overrides: Partial<Parameters<typeof getDefaultRoute>[0]> = {}) {
  return {
    availableWorkspaces: [] as string[],
    mustChangePassword: false,
    primaryRole: null as Role | null,
    roles: [] as Role[],
    ...overrides,
  };
}

describe('getDefaultRoute', () => {
  it('returns changePasswordRequired when mustChangePassword is true', () => {
    const route = getDefaultRoute(makeUser({ mustChangePassword: true }));
    expect(route).toBe(ROUTES.changePasswordRequired);
  });

  describe('role priority', () => {
    it('SYSTEM_ADMIN gets system workspace even when admin workspace is also available', () => {
      const route = getDefaultRoute(makeUser({
        availableWorkspaces: ['admin', 'system'],
        primaryRole: Role.SYSTEM_ADMIN,
        roles: [Role.SYSTEM_ADMIN, Role.ADMINISTRATOR],
      }));
      expect(route).toBe(WORKSPACE_HOME_ROUTES.system);
    });

    it('SYSTEM_ADMIN without system workspace falls back to first availableWorkspace', () => {
      const route = getDefaultRoute(makeUser({
        availableWorkspaces: ['admin'],
        primaryRole: Role.SYSTEM_ADMIN,
        roles: [Role.SYSTEM_ADMIN],
      }));
      expect(route).toBe(WORKSPACE_HOME_ROUTES.admin);
    });

    it('ADMINISTRATOR gets admin workspace', () => {
      const route = getDefaultRoute(makeUser({
        availableWorkspaces: ['admin'],
        primaryRole: Role.ADMINISTRATOR,
        roles: [Role.ADMINISTRATOR],
      }));
      expect(route).toBe(WORKSPACE_HOME_ROUTES.admin);
    });

    it('user with SYSTEM_ADMIN and multiple roles gets system workspace (highest priority)', () => {
      const route = getDefaultRoute(makeUser({
        availableWorkspaces: ['teacher', 'admin', 'system'],
        primaryRole: Role.SYSTEM_ADMIN,
        roles: [Role.SYSTEM_ADMIN, Role.ADMINISTRATOR, Role.TEACHER],
      }));
      expect(route).toBe(WORKSPACE_HOME_ROUTES.system);
    });

    it('user with ADMINISTRATOR and TEACHER roles gets admin workspace (higher priority)', () => {
      const route = getDefaultRoute(makeUser({
        availableWorkspaces: ['teacher', 'admin'],
        primaryRole: Role.ADMINISTRATOR,
        roles: [Role.ADMINISTRATOR, Role.TEACHER],
      }));
      expect(route).toBe(WORKSPACE_HOME_ROUTES.admin);
    });
  });

  describe('fallback behavior', () => {
    it('uses primaryRole when availableWorkspaces is empty', () => {
      const route = getDefaultRoute(makeUser({
        availableWorkspaces: [],
        primaryRole: Role.SYSTEM_ADMIN,
      }));
      expect(route).toBe(WORKSPACE_HOME_ROUTES.system);
    });

    it('uses roles[] as fallback when primaryRole is null and availableWorkspaces is empty', () => {
      const route = getDefaultRoute(makeUser({
        availableWorkspaces: [],
        primaryRole: null,
        roles: [Role.SYSTEM_ADMIN],
      }));
      expect(route).toBe(WORKSPACE_HOME_ROUTES.system);
    });

    it('uses the first matching role from roles[]', () => {
      const route = getDefaultRoute(makeUser({
        availableWorkspaces: [],
        primaryRole: null,
        roles: [Role.ADMINISTRATOR, Role.TEACHER],
      }));
      expect(route).toBe(WORKSPACE_HOME_ROUTES.admin);
    });

    it('falls back to first availableWorkspace when no role has a matching workspace', () => {
      const route = getDefaultRoute(makeUser({
        availableWorkspaces: ['teacher'],
        primaryRole: Role.SYSTEM_ADMIN,
        roles: [],
      }));
      expect(route).toBe(WORKSPACE_HOME_ROUTES.teacher);
    });

    it('throws when nothing is available (contract error, not silent null)', () => {
      expect(() => getDefaultRoute(makeUser({
        availableWorkspaces: [],
        primaryRole: null,
        roles: [],
      }))).toThrow('Cannot determine default route');
    });
  });

  describe('never returns profile', () => {
    it('never returns /profile for any valid state', () => {
      const states = [
        makeUser({ availableWorkspaces: ['system'], primaryRole: Role.SYSTEM_ADMIN }),
        makeUser({ availableWorkspaces: ['admin'], primaryRole: Role.ADMINISTRATOR }),
        makeUser({ availableWorkspaces: ['content'], primaryRole: Role.CONTENT_MANAGER }),
        makeUser({ availableWorkspaces: ['teacher'], primaryRole: Role.TEACHER }),
        makeUser({ availableWorkspaces: ['student'], primaryRole: Role.STUDENT }),
        makeUser({ availableWorkspaces: ['parent'], primaryRole: Role.PARENT }),
        makeUser({ availableWorkspaces: [], primaryRole: Role.SYSTEM_ADMIN }),
        makeUser({ availableWorkspaces: [], primaryRole: null, roles: [Role.SYSTEM_ADMIN] }),
      ];
      for (const state of states) {
        const route = getDefaultRoute(state);
        expect(route).not.toBe(ROUTES.profile);
      }
    });
  });
});
