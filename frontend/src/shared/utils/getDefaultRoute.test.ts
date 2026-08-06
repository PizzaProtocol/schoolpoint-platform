import { describe, it, expect } from 'vitest';
import { ROUTES, WORKSPACE_HOME_ROUTES } from '../../app/router/routes';
import { getDefaultRoute } from './getDefaultRoute';

describe('getDefaultRoute', () => {
  it('redirects to change-password-required when mustChangePassword is true', () => {
    const route = getDefaultRoute({
      defaultWorkspace: 'system',
      mustChangePassword: true,
    });
    expect(route).toBe(ROUTES.changePasswordRequired);
  });

  it('returns the workspace home route for SYSTEM', () => {
    const route = getDefaultRoute({
      defaultWorkspace: 'system',
      mustChangePassword: false,
    });
    expect(route).toBe(WORKSPACE_HOME_ROUTES.system);
  });

  it('returns the workspace home route for ADMIN', () => {
    const route = getDefaultRoute({
      defaultWorkspace: 'admin',
      mustChangePassword: false,
    });
    expect(route).toBe(WORKSPACE_HOME_ROUTES.admin);
  });

  it('returns the workspace home route for CONTENT', () => {
    const route = getDefaultRoute({
      defaultWorkspace: 'content',
      mustChangePassword: false,
    });
    expect(route).toBe(WORKSPACE_HOME_ROUTES.content);
  });

  it('returns the workspace home route for TEACHER', () => {
    const route = getDefaultRoute({
      defaultWorkspace: 'teacher',
      mustChangePassword: false,
    });
    expect(route).toBe(WORKSPACE_HOME_ROUTES.teacher);
  });

  it('returns the workspace home route for STUDENT', () => {
    const route = getDefaultRoute({
      defaultWorkspace: 'student',
      mustChangePassword: false,
    });
    expect(route).toBe(WORKSPACE_HOME_ROUTES.student);
  });

  it('returns the workspace home route for PARENT', () => {
    const route = getDefaultRoute({
      defaultWorkspace: 'parent',
      mustChangePassword: false,
    });
    expect(route).toBe(WORKSPACE_HOME_ROUTES.parent);
  });

  it('throws on unknown workspace', () => {
    expect(() =>
      getDefaultRoute({
        defaultWorkspace: 'unknown' as never,
        mustChangePassword: false,
      }),
    ).toThrow(/Unknown defaultWorkspace/);
  });
});
