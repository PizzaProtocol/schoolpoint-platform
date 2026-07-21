import { WorkspaceId, type WorkspaceId as WorkspaceIdType } from '../../shared/navigation/workspaces/WorkspaceId';

/**
 * ── Single source of truth for all in-app routes ──────────────────────────
 *
 * Architecture rules:
 *
 * 1. Workspace ≠ business permission.
 *    Backend returns accessible workspaces via dedicated *_WORKSPACE permissions.
 *    Frontend never computes workspaces from roles or business permissions.
 *
 * 2. WORKSPACE_HOME_ROUTES is the ONLY place that maps a workspace identifier
 *    to its home route.  DashboardRouter, getDefaultRoute, and navigation
 *    must reference this map, not create their own.
 *
 * 3. Base workspace paths live in ROUTES.  Workspace-specific sub-routes live
 *    in per-workspace objects (SYSTEM_ROUTES, ADMIN_ROUTES, etc.) and are
 *    derived from ROUTES bases via template literals.
 */


/* ═══════════════════════════════════════════════════════════════════════════
   Base routes
   ═══════════════════════════════════════════════════════════════════════════ */

export const ROUTES = {

  // ── Public ──────────────────────────────────────────────────────────────
  login: '/login',
  forgotPassword: '/forgot-password',
  emailConfirmation: '/email-confirmation',
  verifyEmail: '/verify-email',
  changePassword: '/change-password',
  changePasswordRequired: '/change-password-required',
  resetPassword: '/reset-password',
  logout: '/logout',

  // ── Workspace roots ────────────────────────────────────────────────────
  system: '/system',
  admin: '/admin',
  content: '/content',
  teacher: '/teacher',
  student: '/student',
  parent: '/parent',

  // ── Assessment (cross-workspace module) ─────────────────────────────────
  assessment: '/assessment',
  assessmentQuizzes:        '/assessment/quizzes',
  assessmentQuestions:      '/assessment/questions',
  assessmentQuestionsNew:   '/assessment/questions/new',
  assessmentQuestionDetails:'/assessment/questions/:id',
  assessmentQuestionEdit:   '/assessment/questions/:id/edit',

  // ── Onboarding ──────────────────────────────────────────────────────────
  onboarding: '/onboarding',

  // ── System ──────────────────────────────────────────────────────────────
  accessDenied: '/access-denied',

  // ── Personal profile ────────────────────────────────────────────────────
  profile: '/profile',
  profileGeneral: '/profile',
  profileContacts: '/profile/contacts',
  profileSecurity: '/profile/security',
  profilePreferences: '/profile/preferences',
  profileNotifications: '/profile/notifications',

  // ── Legacy /account/* aliases (redirected to /profile/* in the router) ──
  account: '/account',
  accountProfile: '/account/profile',
  accountSecurity: '/account/security',
  accountChangePassword: '/account/security/change-password',
  accountSessions: '/account/sessions',
  accountNotifications: '/account/notifications',
  accountAppearance: '/account/appearance',
  accountActivity: '/account/activity',
  accountPreferences: '/account/preferences',

  // ── Legacy platform settings (outside workspace, not yet migrated) ──────
  // Scheduled for removal after migration to /admin/settings is complete.
  settings: '/settings',
  settingsGeneral: '/settings/general',
  settingsSchool: '/settings/school',
  settingsAcademicYear: '/settings/academic-year',
  settingsEmail: '/settings/email',
  settingsSmtp: '/settings/smtp',
  settingsSecurity: '/settings/security',
  settingsChangePassword: '/settings/change-password',
  settingsIntegrations: '/settings/integrations',
  settingsFeatureFlags: '/settings/feature-flags',
  settingsOrganization: '/settings/organization',

} as const;

export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES];


/* ═══════════════════════════════════════════════════════════════════════════
   Workspace-specific sub-routes
   ═══════════════════════════════════════════════════════════════════════════
   Derived from ROUTES bases so that changing the root updates every child. */

/**
 * System workspace sub-routes.
 */
export const SYSTEM_ROUTES = {
  administrators:   `${ROUTES.system}/administrators` as const,
  roles:            `${ROUTES.system}/roles` as const,
  rolePermissions:  `${ROUTES.system}/roles/permissions` as const,
  systemHealth:     `${ROUTES.system}/system-health` as const,
  developer:        `${ROUTES.system}/developer` as const,
} as const;

/**
 * Admin workspace sub-routes.
 */
export const ADMIN_ROUTES = {
  referenceSubjects:       `${ROUTES.admin}/reference/subjects` as const,
  referenceSubjectTypes:   `${ROUTES.admin}/reference/subject-types` as const,
  referenceSubjectCategories: `${ROUTES.admin}/reference/subject-categories` as const,
  referenceLearningAreas:  `${ROUTES.admin}/reference/learning-areas` as const,
  referenceEducationAreas: `${ROUTES.admin}/reference/education-areas` as const,
  referenceClasses:        `${ROUTES.admin}/reference/classes` as const,
  referenceCurriculum:     `${ROUTES.admin}/reference/curriculum` as const,
  referencePrograms:       `${ROUTES.admin}/reference/programs` as const,
  accessRecovery:          `${ROUTES.admin}/access-recovery` as const,
} as const;

/**
 * Content workspace sub-routes.
 */
export const CONTENT_ROUTES = {
  subjects:        `${ROUTES.content}/subjects` as const,
  topics:          `${ROUTES.content}/topics` as const,
  topicRequests:   `${ROUTES.content}/topic-requests` as const,
  lessons:         `${ROUTES.content}/lessons` as const,
  exercises:       `${ROUTES.content}/exercises` as const,
  questions:       `${ROUTES.content}/questions` as const,
  tests:           `${ROUTES.content}/tests` as const,
  scenarios:       `${ROUTES.content}/scenarios` as const,
  library:         `${ROUTES.content}/library` as const,
  characters:      `${ROUTES.content}/characters` as const,
  images:          `${ROUTES.content}/images` as const,
  videos:          `${ROUTES.content}/videos` as const,
  audio:           `${ROUTES.content}/audio` as const,
  drafts:          `${ROUTES.content}/drafts` as const,
  review:          `${ROUTES.content}/review` as const,
  published:       `${ROUTES.content}/published` as const,
  archive:         `${ROUTES.content}/archive` as const,
  coverage:        `${ROUTES.content}/coverage` as const,
  usage:           `${ROUTES.content}/usage` as const,
  recommendations: `${ROUTES.content}/recommendations` as const,
} as const;


/* ═══════════════════════════════════════════════════════════════════════════
   Workspace home routes
   ═══════════════════════════════════════════════════════════════════════════
   Single source of truth — consumers must NOT create their own mapping. */

export const WORKSPACE_HOME_ROUTES: Record<WorkspaceIdType, RoutePath> = {
  [WorkspaceId.SYSTEM_ADMIN]:  ROUTES.system,
  [WorkspaceId.PLATFORM_ADMIN]: ROUTES.admin,
  [WorkspaceId.CONTENT_STUDIO]: ROUTES.content,
  [WorkspaceId.TEACHER]: ROUTES.teacher,
  [WorkspaceId.STUDENT]: ROUTES.student,
  [WorkspaceId.PARENT]:  ROUTES.parent,
};


/* ═══════════════════════════════════════════════════════════════════════════
   Route guards
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Routes a user with `mustChangePassword` may visit without being redirected
 * to the forced password-change page.
 */
export const PASSWORD_CHANGE_ALLOWED_ROUTES: readonly RoutePath[] = [
  ROUTES.changePasswordRequired,
  ROUTES.accountChangePassword,
  ROUTES.logout,
];

/**
 * Routes that should NOT clear the auth session on a 401 response.
 * Used during the password-change flow so the user can retry without
 * being logged out.
 */
export const PASSWORD_CHANGE_ROUTE_GUARD: readonly RoutePath[] = [
  ROUTES.changePasswordRequired,
  ROUTES.accountChangePassword,
];
