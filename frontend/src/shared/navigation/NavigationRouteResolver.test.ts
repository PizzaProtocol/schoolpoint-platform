import { describe, it, expect } from 'vitest';
import { resolveNavigationTarget } from './NavigationRouteResolver';
import { NavigationTarget as NT } from './NavigationTarget';

/* ═══════════════════════════════════════════════════════════════════════
   resolveNavigationTarget
   ═══════════════════════════════════════════════════════════════════════ */

describe('resolveNavigationTarget', () => {
  describe('cross-workspace (absolute) targets', () => {
    it('SYSTEM_HEALTH always resolves to /system/system-health', () => {
      expect(resolveNavigationTarget(NT.SYSTEM_HEALTH, 'system')).toBe('/system/system-health');
      expect(resolveNavigationTarget(NT.SYSTEM_HEALTH, 'admin')).toBe('/system/system-health');
      expect(resolveNavigationTarget(NT.SYSTEM_HEALTH, 'content')).toBe('/system/system-health');
    });

    it('PERMISSIONS always resolves to /system/permissions', () => {
      expect(resolveNavigationTarget(NT.PERMISSIONS, 'admin')).toBe('/system/permissions');
    });

    it('ROLE_ASSIGNMENT always resolves to /system/role-assignment', () => {
      expect(resolveNavigationTarget(NT.ROLE_ASSIGNMENT, 'admin')).toBe('/system/role-assignment');
    });

    it('PROGRAMS always resolves to /admin/programs', () => {
      expect(resolveNavigationTarget(NT.PROGRAMS, 'admin')).toBe('/admin/programs');
      expect(resolveNavigationTarget(NT.PROGRAMS, 'content')).toBe('/admin/programs');
    });

    it('keeps the physical media registry and the exercise-document registry on distinct routes', () => {
      expect(resolveNavigationTarget(NT.MEDIA_MANAGEMENT, 'system')).toBe('/system/media');
      expect(resolveNavigationTarget(NT.ADMIN_MEDIA_ASSETS, 'system')).toBe('/system/media/assets');
      expect(resolveNavigationTarget(NT.ADMIN_MEDIA_DOCUMENTS, 'system')).toBe(
        '/system/media/exercise-documents',
      );
    });
  });

  describe('workspace-relative targets — SYSTEM workspace', () => {
    it('DASHBOARD resolves to /system', () => {
      expect(resolveNavigationTarget(NT.DASHBOARD, 'system')).toBe('/system');
    });

    it('USERS resolves to /system/users', () => {
      expect(resolveNavigationTarget(NT.USERS, 'system')).toBe('/system/users');
    });

    it('ROLES resolves to /system/roles', () => {
      expect(resolveNavigationTarget(NT.ROLES, 'system')).toBe('/system/roles');
    });

    it('AUDIT resolves to /system/audit', () => {
      expect(resolveNavigationTarget(NT.AUDIT, 'system')).toBe('/system/audit');
    });

    it('SETTINGS resolves to /system/settings', () => {
      expect(resolveNavigationTarget(NT.SETTINGS, 'system')).toBe('/system/settings');
    });

    it('STAFF resolves to /system/staff', () => {
      expect(resolveNavigationTarget(NT.STAFF, 'system')).toBe('/system/staff');
    });

    it('ACCESS_RECOVERY resolves to /system/access-recovery', () => {
      expect(resolveNavigationTarget(NT.ACCESS_RECOVERY, 'system')).toBe('/system/access-recovery');
    });

    it('never has /admin prefix for SYSTEM_ADMIN', () => {
      const systemTargets = [
        NT.DASHBOARD, NT.USERS, NT.ROLES, NT.ADMINISTRATORS,
        NT.AUDIT, NT.SETTINGS, NT.STAFF, NT.ACCESS_RECOVERY,
      ];
      for (const target of systemTargets) {
        const route = resolveNavigationTarget(target, 'system');
        expect(route).not.toBeNull();
        expect(route).not.toMatch(/^\/admin/);
      }
    });
  });

  describe('workspace-relative targets — ADMIN workspace', () => {
    it('DASHBOARD resolves to /admin', () => {
      expect(resolveNavigationTarget(NT.DASHBOARD, 'admin')).toBe('/admin');
    });

    it('USERS resolves to /admin/users', () => {
      expect(resolveNavigationTarget(NT.USERS, 'admin')).toBe('/admin/users');
    });

    it('ROLES resolves to /admin/roles', () => {
      expect(resolveNavigationTarget(NT.ROLES, 'admin')).toBe('/admin/roles');
    });

    it('AUDIT resolves to /admin/audit', () => {
      expect(resolveNavigationTarget(NT.AUDIT, 'admin')).toBe('/admin/audit');
    });

    it('SETTINGS resolves to /admin/settings', () => {
      expect(resolveNavigationTarget(NT.SETTINGS, 'admin')).toBe('/admin/settings');
    });

    it('SCHOOLS resolves to /admin/schools', () => {
      expect(resolveNavigationTarget(NT.SCHOOLS, 'admin')).toBe('/admin/schools');
    });

    it('STUDENTS resolves to /admin/students', () => {
      expect(resolveNavigationTarget(NT.STUDENTS, 'admin')).toBe('/admin/students');
    });

    it('never has /system prefix for ADMINISTRATOR', () => {
      const adminTargets = [
        NT.DASHBOARD, NT.USERS, NT.ROLES, NT.ADMINISTRATORS,
        NT.AUDIT, NT.SETTINGS, NT.STAFF, NT.SCHOOLS, NT.STUDENTS,
      ];
      for (const target of adminTargets) {
        const route = resolveNavigationTarget(target, 'admin');
        expect(route).not.toBeNull();
        expect(route).not.toMatch(/^\/system/);
      }
    });
  });

  describe('workspace-relative targets — CONTENT workspace', () => {
    it('CONTENT_DASHBOARD resolves to /content', () => {
      expect(resolveNavigationTarget(NT.CONTENT_DASHBOARD, 'content')).toBe('/content');
    });

    it('PROGRAMS resolves to /admin/programs (Platform Administration workspace)', () => {
      expect(resolveNavigationTarget(NT.PROGRAMS, 'content')).toBe('/admin/programs');
    });

    it('TOPIC_PROPOSALS resolves to /content/suggestions', () => {
      expect(resolveNavigationTarget(NT.TOPIC_PROPOSALS, 'content')).toBe('/content/suggestions');
    });

    it('QUIZZES resolves to /content/tests', () => {
      expect(resolveNavigationTarget(NT.QUIZZES, 'content')).toBe('/content/tests');
    });

    it('SCENARIOS resolves to /content/scenarios', () => {
      expect(resolveNavigationTarget(NT.SCENARIOS, 'content')).toBe('/content/scenarios');
    });

    it('QUESTION_BANK resolves to /content/questions', () => {
      expect(resolveNavigationTarget(NT.QUESTION_BANK, 'content')).toBe('/content/questions');
    });
  });

  describe('no workspaceId provided', () => {
    it('returns null for relative targets when workspaceId is missing', () => {
      expect(resolveNavigationTarget(NT.USERS)).toBeNull();
      expect(resolveNavigationTarget(NT.DASHBOARD)).toBeNull();
      expect(resolveNavigationTarget(NT.ROLES)).toBeNull();
    });

    it('still resolves absolute targets without workspaceId', () => {
      expect(resolveNavigationTarget(NT.SYSTEM_HEALTH)).toBe('/system/system-health');
    });
  });

  describe('unknown workspace', () => {
    it('returns null for relative targets in unknown workspace', () => {
      expect(resolveNavigationTarget(NT.USERS, 'unknown')).toBeNull();
    });

    it('still resolves absolute targets in unknown workspace', () => {
      expect(resolveNavigationTarget(NT.SYSTEM_HEALTH, 'unknown')).toBe('/system/system-health');
    });
  });
});

describe('resolveNavigationTarget — edge cases', () => {
    it('returns null when target is null', () => {
      expect(resolveNavigationTarget(null)).toBeNull();
    });

    it('returns null when target is undefined', () => {
      expect(resolveNavigationTarget(undefined)).toBeNull();
    });

    it('returns null when target is null even with workspaceId', () => {
      expect(resolveNavigationTarget(null, 'system')).toBeNull();
    });

    it('never throws for any nodeType', () => {
      const targets = [null, undefined, 'USERS', 'DASHBOARD', 'SYSTEM_HEALTH'] as const;
      for (const t of targets) {
        expect(() => resolveNavigationTarget(t)).not.toThrow();
      }
    });
  });
