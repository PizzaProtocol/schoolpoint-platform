/*
 * =============================================================================
 * Quick Action Configuration
 * =============================================================================
 *
 * Single source of truth for all Dashboard Quick Actions.
 *
 * Architecture rules:
 *   1. PURE DATA — no React, no RBAC, no business logic.
 *   2. iconKey is resolved at render time by QuickActionIcon resolver.
 *   3. id is the single business identifier.
 *   4. capability describes the business intent — resolved by PermissionResolver.
 *   5. The array is immutable (ReadonlyArray + Object.freeze).
 *   6. satisfies enables compile-time structural checks.
 *
 * Permission model:
 *   permissionMode = ALL (default): user must have EVERY resolved permission.
 *   permissionMode = ANY:          user needs at least ONE resolved permission.
 *
 * =============================================================================
 */

import {
  QuickActionGroup,
  PermissionMatchMode,
  QuickActionIcon,
  Capability,
} from './quick-actions.types';
import type { QuickActionDefinition } from './quick-actions.types';

const ACTIONS = [
  // ── Platform Admin ──────────────────────────────────────────
  {
    id: 'add-school',
    iconKey: QuickActionIcon.SCHOOL,
    labelKey: 'adminDashboard.actionAddSchool',
    path: '/admin/schools',
    color: '#4CAF50',
    capability: Capability.ADD_SCHOOL,
    group: QuickActionGroup.PLATFORM_ADMIN,
  },
  {
    id: 'add-subject',
    iconKey: QuickActionIcon.SUBJECT,
    labelKey: 'adminDashboard.actionAddSubject',
    path: '/admin/reference/subjects',
    color: '#9C27B0',
    capability: Capability.ADD_SUBJECT,
    group: QuickActionGroup.PLATFORM_ADMIN,
  },
  {
    id: 'add-program',
    iconKey: QuickActionIcon.PROGRAM,
    labelKey: 'adminDashboard.actionAddProgram',
    path: '/admin/reference/programs',
    color: '#FF9800',
    capability: Capability.ADD_PROGRAM,
    group: QuickActionGroup.PLATFORM_ADMIN,
  },
  {
    id: 'add-teacher',
    iconKey: QuickActionIcon.USER,
    labelKey: 'adminDashboard.actionAddTeacher',
    path: '/admin/users',
    color: '#2196F3',
    capability: Capability.ADD_TEACHER,
    group: QuickActionGroup.PLATFORM_ADMIN,
  },
  {
    id: 'import-schools',
    iconKey: QuickActionIcon.IMPORT,
    labelKey: 'adminDashboard.actionImportSchools',
    path: '/admin/schools',
    color: '#607D8B',
    capability: Capability.IMPORT_SCHOOLS,
    group: QuickActionGroup.PLATFORM_ADMIN,
  },
  {
    id: 'export-report',
    iconKey: QuickActionIcon.EXPORT,
    labelKey: 'adminDashboard.actionExportReport',
    path: '/admin/statistics',
    color: '#00BCD4',
    capability: Capability.EXPORT_REPORT,
    group: QuickActionGroup.PLATFORM_ADMIN,
  },

  // ── Content Admin ───────────────────────────────────────────
  {
    id: 'add-subject-content',
    iconKey: QuickActionIcon.ADD,
    labelKey: 'dashboardAdmin.addSubject',
    path: '/reference/subjects/new',
    color: '#9C27B0',
    capability: Capability.ADD_SUBJECT,
    group: QuickActionGroup.CONTENT_ADMIN,
  },
  {
    id: 'add-grade-level',
    iconKey: QuickActionIcon.GRADE_LEVEL,
    labelKey: 'dashboardAdmin.addGradeLevel',
    path: '/grade-levels/new',
    color: '#4CAF50',
    capability: Capability.ADD_GRADE_LEVEL,
    group: QuickActionGroup.CONTENT_ADMIN,
  },
  {
    id: 'create-quiz',
    iconKey: QuickActionIcon.QUIZ,
    labelKey: 'dashboardAdmin.createQuiz',
    path: '/quizzes/new',
    color: '#FF9800',
    capability: Capability.CREATE_QUIZ,
    group: QuickActionGroup.CONTENT_ADMIN,
  },
  {
    id: 'import-questions',
    iconKey: QuickActionIcon.IMPORT,
    labelKey: 'dashboardAdmin.importQuestions',
    path: '/assessment/questions',
    color: '#2196F3',
    capability: Capability.IMPORT_QUESTIONS,
    group: QuickActionGroup.CONTENT_ADMIN,
  },
  {
    id: 'add-question',
    iconKey: QuickActionIcon.QUESTION,
    labelKey: 'dashboardAdmin.addQuestion',
    path: '/questions/new',
    color: '#E91E63',
    capability: Capability.ADD_QUESTION,
    group: QuickActionGroup.CONTENT_ADMIN,
  },

  // ── System Admin ────────────────────────────────────────────
  {
    id: 'create-user',
    iconKey: QuickActionIcon.USER,
    labelKey: 'dashboard.createUser',
    path: '/users',
    color: '#2196F3',
    capability: Capability.CREATE_USER,
    group: QuickActionGroup.SYSTEM_ADMIN,
  },
  {
    id: 'add-administrator',
    iconKey: QuickActionIcon.VERIFIED_USER,
    labelKey: 'dashboard.addAdministrator',
    path: '/administrators',
    color: '#FF9800',
    capability: Capability.ADD_ADMINISTRATOR,
    group: QuickActionGroup.SYSTEM_ADMIN,
  },
] satisfies readonly QuickActionDefinition[];

const FROZEN_ACTIONS = Object.freeze(ACTIONS.map((a) => Object.freeze(a)));
export default FROZEN_ACTIONS;

/* ─── Config validation (development only) ──────────────────────── */

if (typeof document !== 'undefined' && import.meta.env.DEV) {
  validateConfig(FROZEN_ACTIONS);
}

function validateConfig(
  actions: ReadonlyArray<QuickActionDefinition>,
): void {
  const ids = new Set<string>();
  const labelKeys = new Set<string>();

  for (const a of actions) {
    if (ids.has(a.id)) {
      throw new Error(`[QuickActions] Duplicate id: "${a.id}"`);
    }
    ids.add(a.id);

    if (labelKeys.has(a.labelKey)) {
      throw new Error(
        `[QuickActions] Duplicate labelKey: "${a.labelKey}" (id="${a.id}")`,
      );
    }
    labelKeys.add(a.labelKey);

    if (!Object.values(QuickActionIcon).includes(a.iconKey)) {
      throw new Error(
        `[QuickActions] Unknown iconKey: "${a.iconKey}" (id="${a.id}")`,
      );
    }

    if (!Object.values(Capability).includes(a.capability)) {
      throw new Error(
        `[QuickActions] Unknown capability: "${a.capability}" (id="${a.id}")`,
      );
    }

    if (
      a.group &&
      !Object.values(QuickActionGroup).includes(a.group)
    ) {
      throw new Error(
        `[QuickActions] Unknown group: "${a.group}" (id="${a.id}")`,
      );
    }

    if (
      a.permissionMode &&
      !Object.values(PermissionMatchMode).includes(a.permissionMode)
    ) {
      throw new Error(
        `[QuickActions] Unknown permissionMode: "${a.permissionMode}" (id="${a.id}")`,
      );
    }
  }
}
