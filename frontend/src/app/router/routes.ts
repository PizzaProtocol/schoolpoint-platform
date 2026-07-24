import { NavigationTarget } from '../../shared/navigation/NavigationTarget';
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
  permissions:      `${ROUTES.system}/permissions` as const,
  roleAssignment:   `${ROUTES.system}/role-assignment` as const,
  users:            `${ROUTES.system}/users` as const,
  audit:            `${ROUTES.system}/audit` as const,
  settings:         `${ROUTES.system}/settings` as const,
  staff:            `${ROUTES.system}/staff` as const,
  accessRecovery:   `${ROUTES.system}/access-recovery` as const,
} as const;

/**
 * Admin workspace sub-routes.
 */
export const ADMIN_PATH_SEGMENTS = {
  users:                     'users',
  referenceSubjects:         'reference/subjects',
  referenceSubjectTypes:     'reference/subject-types',
  referenceSubjectCategories:'reference/subject-categories',
  referenceLearningAreas:    'reference/learning-areas',
  referenceEducationAreas:   'reference/education-areas',
  referenceEducationSystems: 'reference/education-systems',
  referenceCurriculum:       'reference/curriculum',
  referencePrograms:         'reference/programs',
  referenceClasses:          'reference/classes',
  referenceGrades:           'reference/grades',
  educationSystems:          'education-systems',
} as const;

export const ADMIN_ROUTES = {
  referenceSubjects:          `${ROUTES.admin}/reference/subjects` as const,
  referenceSubjectTypes:      `${ROUTES.admin}/reference/subject-types` as const,
  referenceSubjectCategories: `${ROUTES.admin}/reference/subject-categories` as const,
  referenceLearningAreas:     `${ROUTES.admin}/reference/learning-areas` as const,
  referenceEducationAreas:    `${ROUTES.admin}/reference/education-areas` as const,
  referenceEducationSystems:  `${ROUTES.admin}/reference/education-systems` as const,
  referenceClasses:           `${ROUTES.admin}/reference/classes` as const,
  referenceCurriculum:        `${ROUTES.admin}/reference/curriculum` as const,
  referencePrograms:          `${ROUTES.admin}/reference/programs` as const,
  referenceGrades:            `${ROUTES.admin}/reference/grades` as const,
  referenceCities:            `${ROUTES.admin}/reference/cities` as const,
  referenceDistricts:         `${ROUTES.admin}/reference/districts` as const,
  referenceStreets:           `${ROUTES.admin}/reference/streets` as const,
  referenceMicrodistricts:    `${ROUTES.admin}/reference/microdistricts` as const,
  accessRecovery:             `${ROUTES.admin}/access-recovery` as const,
  users:                      `${ROUTES.admin}/users` as const,
  roles:                      `${ROUTES.admin}/roles` as const,
  staff:                      `${ROUTES.admin}/staff` as const,
  audit:                      `${ROUTES.admin}/audit` as const,
  settings:                   `${ROUTES.admin}/settings` as const,
  invitations:                `${ROUTES.admin}/invitations` as const,
  organizations:              `${ROUTES.admin}/organizations` as const,
  schools:                    `${ROUTES.admin}/schools` as const,
  classes:                    `${ROUTES.admin}/classes` as const,
  gradingSystems:             `${ROUTES.admin}/grading-systems` as const,
  scoreRules:                 `${ROUTES.admin}/score-rules` as const,
  statistics:                 `${ROUTES.admin}/statistics` as const,
  security:                   `${ROUTES.admin}/settings/security` as const,
  students:                   `${ROUTES.admin}/students` as const,
  teachers:                   `${ROUTES.admin}/teachers` as const,
  grades:                     `${ROUTES.admin}/grades` as const,
  achievements:               `${ROUTES.admin}/achievements` as const,
  reports:                    `${ROUTES.admin}/reports` as const,
  developer:                  `${ROUTES.admin}/developer` as const,
  educationSystems:           `${ROUTES.admin}/education-systems` as const,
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
  programs:        `${ROUTES.content}/programs` as const,
  curriculum:      `${ROUTES.content}/curriculum` as const,
  sections:        `${ROUTES.content}/sections` as const,
  exams:           `${ROUTES.content}/exams` as const,
} as const;

/**
 * Relative route segments for declaring content-studio routes
 * inside nested `<Route>` components.
 *
 * These are relative child paths intended for React Router's `path` prop.
 */
export const CONTENT_ROUTE_SEGMENTS = {
  dashboard:       '',
  programs:        'programs',
  curriculum:      'curriculum',
  subjects:        'subjects',
  topics:          'topics',
  topicRequests:   'topic-requests',
  sections:        'sections',
  lessons:         'lessons',
  exercises:       'exercises',
  questions:       'questions',
  tests:           'tests',
  testsNew:        'tests/new',
  exams:           'exams',
  scenarios:       'scenarios',
  library:         'library',
  characters:      'characters',
  images:          'images',
  videos:          'videos',
  audio:           'audio',
  drafts:          'drafts',
  review:          'review',
  published:       'published',
  archive:         'archive',
  coverage:        'coverage',
  usage:           'usage',
  recommendations: 'recommendations',
  courses:         'courses',
  chapters:        'chapters',
  activities:      'activities',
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
   Navigation target → route mapping (NavigationRouteResolver source)
   ═══════════════════════════════════════════════════════════════════════════
   Single source of truth — NavigationRouteResolver must NOT contain any
   string literals; it imports these maps instead.

   Keys are NavigationTarget string values.
   Values are workspace-relative suffixes (for NAV_SUFFIXES) or
   cross-workspace absolute paths (for NAV_ABSOLUTE). */

export const NAV_SUFFIXES: Record<string, string> = {
  [NavigationTarget.DASHBOARD]: '',
  [NavigationTarget.MY_DASHBOARD]: '',
  [NavigationTarget.SYS_DASHBOARD]: '',
  [NavigationTarget.USERS]: '/users',
  [NavigationTarget.ROLES]: '/roles',
  [NavigationTarget.ADMINISTRATORS]: '/staff',
  [NavigationTarget.AUDIT]: '/audit',
  [NavigationTarget.SETTINGS]: '/settings',
  [NavigationTarget.STAFF]: '/staff',
  [NavigationTarget.ACCESS_RECOVERY]: '/access-recovery',
  [NavigationTarget.DEVELOPER]: '/developer',
  [NavigationTarget.INVITATIONS]: '/invitations',
  [NavigationTarget.ORGANIZATIONS]: '/organizations',
  [NavigationTarget.SCHOOLS]: '/schools',
  [NavigationTarget.CLASSES]: '/classes',
  [NavigationTarget.REFERENCE_SUBJECTS]: `/${ADMIN_PATH_SEGMENTS.referenceSubjects}`,
  [NavigationTarget.REFERENCE_SCHOOLS]: '/reference/schools',
  [NavigationTarget.REFERENCE_GRADES]: `/${ADMIN_PATH_SEGMENTS.referenceGrades}`,
  [NavigationTarget.SUBJECT_TYPES]: `/${ADMIN_PATH_SEGMENTS.referenceSubjectTypes}`,
  [NavigationTarget.SUBJECT_CATEGORIES]: `/${ADMIN_PATH_SEGMENTS.referenceSubjectCategories}`,
  [NavigationTarget.REFERENCE_LEARNING_AREAS]: `/${ADMIN_PATH_SEGMENTS.referenceLearningAreas}`,
  [NavigationTarget.REFERENCE_EDUCATION_SYSTEMS]: `/${ADMIN_PATH_SEGMENTS.referenceEducationSystems}`,
  [NavigationTarget.REFERENCE_CURRICULUM]: `/${ADMIN_PATH_SEGMENTS.referenceCurriculum}`,
  [NavigationTarget.REFERENCE_PROGRAMS]: `/${ADMIN_PATH_SEGMENTS.referencePrograms}`,
  [NavigationTarget.LEARNING_AREAS]: `/${ADMIN_PATH_SEGMENTS.referenceLearningAreas}`,
  [NavigationTarget.EDUCATION_AREAS]: `/${ADMIN_PATH_SEGMENTS.referenceEducationAreas}`,
  [NavigationTarget.GRADING_SYSTEMS]: '/grading-systems',
  [NavigationTarget.SCORE_RULES]: '/score-rules',
  [NavigationTarget.CITIES]: '/reference/cities',
  [NavigationTarget.DISTRICTS]: '/reference/districts',
  [NavigationTarget.STREETS]: '/reference/streets',
  [NavigationTarget.MICRODISTRICTS]: '/reference/microdistricts',
  [NavigationTarget.ADMIN_STATISTICS]: '/statistics',
  [NavigationTarget.SECURITY]: '/settings/security',
  [NavigationTarget.STUDENTS]: '/students',
  [NavigationTarget.TEACHERS]: '/teachers',
  [NavigationTarget.GRADES]: '/grades',
  [NavigationTarget.ACHIEVEMENTS]: '/achievements',
  [NavigationTarget.REPORTS]: '/reports',
  [NavigationTarget.CONTENT_DASHBOARD]: CONTENT_ROUTE_SEGMENTS.dashboard,
  [NavigationTarget.CONTENT_SUBJECTS]: `/${CONTENT_ROUTE_SEGMENTS.subjects}`,
  [NavigationTarget.CONTENT_TOPICS]: `/${CONTENT_ROUTE_SEGMENTS.topics}`,
  [NavigationTarget.CONTENT_TOPIC_REQUESTS]: `/${CONTENT_ROUTE_SEGMENTS.topicRequests}`,
  [NavigationTarget.CONTENT_LESSONS]: `/${CONTENT_ROUTE_SEGMENTS.lessons}`,
  [NavigationTarget.CONTENT_EXERCISES]: `/${CONTENT_ROUTE_SEGMENTS.exercises}`,
  [NavigationTarget.CONTENT_QUESTIONS]: `/${CONTENT_ROUTE_SEGMENTS.questions}`,
  [NavigationTarget.CONTENT_TESTS]: `/${CONTENT_ROUTE_SEGMENTS.tests}`,
  [NavigationTarget.CONTENT_SCENARIOS]: `/${CONTENT_ROUTE_SEGMENTS.scenarios}`,
  [NavigationTarget.CONTENT_EXAMS]: `/${CONTENT_ROUTE_SEGMENTS.exams}`,
  [NavigationTarget.LIBRARY]: `/${CONTENT_ROUTE_SEGMENTS.library}`,
  [NavigationTarget.CHARACTERS]: `/${CONTENT_ROUTE_SEGMENTS.characters}`,
  [NavigationTarget.IMAGES]: `/${CONTENT_ROUTE_SEGMENTS.images}`,
  [NavigationTarget.VIDEOS]: `/${CONTENT_ROUTE_SEGMENTS.videos}`,
  [NavigationTarget.AUDIO]: `/${CONTENT_ROUTE_SEGMENTS.audio}`,
  [NavigationTarget.DRAFTS]: `/${CONTENT_ROUTE_SEGMENTS.drafts}`,
  [NavigationTarget.REVIEW]: `/${CONTENT_ROUTE_SEGMENTS.review}`,
  [NavigationTarget.PUBLISHED]: `/${CONTENT_ROUTE_SEGMENTS.published}`,
  [NavigationTarget.ARCHIVE]: `/${CONTENT_ROUTE_SEGMENTS.archive}`,
  [NavigationTarget.COVERAGE]: `/${CONTENT_ROUTE_SEGMENTS.coverage}`,
  [NavigationTarget.USAGE]: `/${CONTENT_ROUTE_SEGMENTS.usage}`,
  [NavigationTarget.RECOMMENDATIONS]: `/${CONTENT_ROUTE_SEGMENTS.recommendations}`,
  [NavigationTarget.COURSES]: `/${CONTENT_ROUTE_SEGMENTS.courses}`,
  [NavigationTarget.CHAPTERS]: `/${CONTENT_ROUTE_SEGMENTS.chapters}`,
  [NavigationTarget.ACTIVITIES]: `/${CONTENT_ROUTE_SEGMENTS.activities}`,
  [NavigationTarget.QUESTION_BANK]: '/questions',
  [NavigationTarget.CREATE_QUESTION]: '/questions/new',
  [NavigationTarget.QUIZZES]: '/tests',
  [NavigationTarget.EXAMS]: '/exams',
  [NavigationTarget.SECTIONS]: '/sections',
} as const;

export const NAV_ABSOLUTE: Record<string, string> = {
  [NavigationTarget.SYSTEM_HEALTH]: SYSTEM_ROUTES.systemHealth,
  [NavigationTarget.PERMISSIONS]: SYSTEM_ROUTES.permissions,
  [NavigationTarget.ROLE_ASSIGNMENT]: SYSTEM_ROUTES.roleAssignment,
  [NavigationTarget.CURRICULUM]: CONTENT_ROUTES.curriculum,
  [NavigationTarget.PROGRAMS]: CONTENT_ROUTES.programs,
} as const;

/* ═══════════════════════════════════════════════════════════════════════════
   Route guards
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Routes a user with `mustChangePassword` may visit without being redirected
 * to the forced password-change page.
 */
/**
 * Relative (child) route paths for use inside nested route definitions.
 * Derived from ROUTES so the absolute path is the single source of truth.
 */
export const RELATIVE_ROUTES = {
  onboarding: ROUTES.onboarding.slice(1),
  accessDenied: ROUTES.accessDenied.slice(1),
} as const;

/**
 * Relative route segments for declaring education-system-scoped routes
 * inside nested `<Route>` components.
 *
 * These are relative child paths intended for React Router's `path` prop.
 */
export const EDUCATION_SYSTEM_ROUTE_SEGMENTS = {
  root: 'education-systems/:educationSystemId',
  learningAreas: 'learning-areas',
  subjectTypes: 'subject-types',
  subjects: 'subjects',
  curriculum: 'curriculum',
  programs: 'programs',
} as const;

/**
 * Relative route segments for declaring reference routes
 * inside nested `<Route>` components.
 *
 * These are relative child paths intended for React Router's `path` prop.
 */
export const REFERENCE_ROUTE_SEGMENTS = {
  subjects:             'subjects',
  subjectTypes:         'subject-types',
  subjectCategories:    'subject-categories',
  learningAreas:        'learning-areas',
  educationAreas:       'education-areas',
  educationSystems:     'education-systems',
  curriculum:           'curriculum',
  programs:             'programs',
  classes:              'classes',
  grades:               'grades',
} as const;

/**
 * Absolute paths for programmatic navigation (`navigate()`, `<Link>`,
 * `<Navigate>`) and UI components (Sidebar, Breadcrumbs).
 *
 * These are full app-relative paths that include the `/admin` prefix
 * and the `:educationSystemId` parameter placeholder.
 */
export const EDUCATION_SYSTEM_ROUTES = {
  detail:      `${ROUTES.admin}/education-systems/:educationSystemId` as const,
  learningAreas:   `${ROUTES.admin}/education-systems/:educationSystemId/learning-areas` as const,
  subjectTypes:    `${ROUTES.admin}/education-systems/:educationSystemId/subject-types` as const,
  subjects:        `${ROUTES.admin}/education-systems/:educationSystemId/subjects` as const,
  curriculum:       `${ROUTES.admin}/education-systems/:educationSystemId/curriculum` as const,
  programs:        `${ROUTES.admin}/education-systems/:educationSystemId/programs` as const,
} as const;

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
