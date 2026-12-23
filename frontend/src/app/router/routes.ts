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
  mediaLibrary:     `${ROUTES.system}/media` as const,
  mediaAssets:      `${ROUTES.system}/media/assets` as const,
} as const;

/**
 * Admin workspace sub-routes.
 */
export const ADMIN_PATH_SEGMENTS = {
  users:                     'users',
  programs:                  'programs',
  referenceSubjects:         'reference/subjects',
  referenceSubjectTypes:     'reference/subject-types',
  referenceLearningAreas:    'reference/learning-areas',
  referenceEducationSystems: 'reference/education-systems',
  educationSystems:          'education-systems',
} as const;

export const ADMIN_ROUTES = {
  programs:                   `${ROUTES.admin}/programs` as const,
  referenceSubjects:          `${ROUTES.admin}/reference/subjects` as const,
  referenceSubjectTypes:      `${ROUTES.admin}/reference/subject-types` as const,
  referenceLearningAreas:     `${ROUTES.admin}/reference/learning-areas` as const,
  referenceEducationSystems:  `${ROUTES.admin}/reference/education-systems` as const,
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
  lessons:         `${ROUTES.content}/lessons` as const,
  activities:      `${ROUTES.content}/activities` as const,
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
  sections:        `${ROUTES.content}/sections` as const,
  exams:           `${ROUTES.content}/exams` as const,
  suggestions:     `${ROUTES.content}/suggestions` as const,
  history:         `${ROUTES.content}/history` as const,
  settings:        `${ROUTES.content}/settings` as const,
} as const;

/**
 * Абсолютный маршрут детальной страницы темы: /content/topics/:topicId.
 * Единственный источник для навигации на карточку темы (Topics List → Details).
 */
export const contentTopicRoute = (topicId: number | string): string =>
  `${ROUTES.content}/topics/${topicId}`;

/**
 * Абсолютный маршрут детальной страницы урока:
 * /content/topics/:topicId/lessons/:lessonId.
 * Урок живёт внутри темы (ADR-014), поэтому путь вложен в карточку темы —
 * бэк-навигация «Тема → Урок» не требует отдельного справочника.
 */
export const contentLessonRoute = (topicId: number | string, lessonId: number | string): string =>
  `${ROUTES.content}/topics/${topicId}/lessons/${lessonId}`;

/**
 * Абсолютный маршрут списка уроков темы:
 * /content/topics/:topicId/lessons.
 * Бэк-навигация Lesson Editor: «←» возвращает в уроки текущей темы,
 * а не на карточку темы и не в глобальный раздел «Уроки».
 */
export const contentTopicLessonsRoute = (topicId: number | string): string =>
  `${ROUTES.content}/topics/${topicId}/lessons`;

/**
 * Абсолютный маршрут редактора документа урока:
 * /content/topics/:topicId/lessons/:lessonId/edit
 * (Lesson Editor — авторинг-воркспейс, ADR-…, LessonDocument RFC).
 */
export const contentLessonEditRoute = (topicId: number | string, lessonId: number | string): string =>
  `${ROUTES.content}/topics/${topicId}/lessons/${lessonId}/edit`;

/**
 * Абсолютный маршрут раздела Content Studio: /content/:section.
 * Единый источник для навигации на список раздела (breadcrumb, дашборд).
 */
export const contentSectionRoute = (section: string): string =>
  `${ROUTES.content}/${section}`;

/**
 * Абсолютный маршрут сущности Content Studio по типу (дашборд-виджеты).
 * Тема ведёт на детальную карточку; урок и тест — на раздел + id
 * (детальных страниц этих сущностей пока нет — прототип).
 */
export const contentEntityRoute = (type: 'topic' | 'lesson' | 'test', id: number | string): string => {
  if (type === 'topic') return contentTopicRoute(id);
  return `${ROUTES.content}/${type === 'test' ? 'tests' : 'lessons'}/${id}`;
};

/**
 * Абсолютный маршрут структуры программы в админке:
 * /admin/programs/:programId/structure.
 */
export const adminProgramStructureRoute = (programId: number | string): string =>
  `${ROUTES.admin}/programs/${programId}/structure`;

/* ═══════════════════════════════════════════════════════════════════════════
   Маршруты создания сущностей Content Studio
   ───────────────────────────────────────────────────────────────────────────
   Единый источник для всех «Создать …» действий (Dashboard быстрые действия,
   кнопки списков, sidebar). Никаких hardcoded строк вида
   `${CONTENT_ROUTES.topics}/new` вне этого файла — только эти helper'ы.

   Создание не спрашивает академический контекст повторно: маршруты попадают
   на страницы, которые сами читают текущий AcademicContext (AcademicContextGuard
   на маршрутах требует PROGRAM_GRADE_SUBJECT). «Отмена»/«Назад» возвращает на
   список текущей секции, где пользователь начал создание.
   ═══════════════════════════════════════════════════════════════════════════ */

interface ContentCreateRouteOptions {
  /** Режим AI-генерации: добавляет `?ai=true`. */
  ai?: boolean;
}

function withAiQuery(route: string, options?: ContentCreateRouteOptions): string {
  return options?.ai ? `${route}?ai=true` : route;
}

/** Создание темы: /content/topics/new */
export const contentTopicCreateRoute = (options?: ContentCreateRouteOptions): string =>
  withAiQuery(`${ROUTES.content}/topics/new`, options);

/** Создание урока: /content/lessons/new */
export const contentLessonCreateRoute = (options?: ContentCreateRouteOptions): string =>
  withAiQuery(`${ROUTES.content}/lessons/new`, options);

/** Создание активности: /content/topics/:topicId/lessons/:lessonId/activities/new */
export const contentActivityCreateRoute = (options?: ContentCreateRouteOptions): string =>
  withAiQuery(`${ROUTES.content}/activities/new`, options);

/** Редактирование активности: /content/topics/:topicId/lessons/:lessonId/activities/:activityId/edit */
export const contentActivityEditRoute = (activityId: number | string): string =>
  `${ROUTES.content}/activities/${activityId}/edit`;

/** Создание упражнения: /content/exercises/new */
export const contentExerciseCreateRoute = (options?: ContentCreateRouteOptions): string =>
  withAiQuery(`${ROUTES.content}/exercises/new`, options);

/** Редактирование упражнения: /content/exercises/:exerciseId/edit */
export const contentExerciseEditRoute = (exerciseId: number | string): string =>
  `${ROUTES.content}/exercises/${exerciseId}/edit`;

/** Создание теста: /content/tests/new */
export const contentTestCreateRoute = (options?: ContentCreateRouteOptions): string =>
  withAiQuery(`${ROUTES.content}/tests/new`, options);

/** Создание сценария: /content/scenarios/new */
export const contentScenarioCreateRoute = (options?: ContentCreateRouteOptions): string =>
  withAiQuery(`${ROUTES.content}/scenarios/new`, options);

/**
 * Relative route segments for declaring content-studio routes
 * inside nested `<Route>` components.
 *
 * These are relative child paths intended for React Router's `path` prop.
 */
export const CONTENT_ROUTE_SEGMENTS = {
  dashboard:       '',
  overview:          'overview',
  content:           'content',
  approval:          'approval',
  subjects:        'subjects',
  sections:        'sections',
  topics:          'topics',
  topicsNew:       'topics/new',
  topicsDetail:    'topics/:topicId',
  lessonDetail:    'topics/:topicId/lessons/:lessonId',
  lessonEdit:      'topics/:topicId/lessons/:lessonId/edit',
  activityEdit:    'topics/:topicId/lessons/:lessonId/activities/:activityId/edit',
  lessonsByTopic:  'topics/:topicId/lessons',
  lessons:         'lessons',
  lessonsNew:      'lessons/new',
  exercises:       'exercises',
  exercisesNew:    'exercises/new',
  exerciseEdit:    'exercises/:exerciseId/edit',
  questions:       'questions',
  tests:           'tests',
  testsNew:        'tests/new',
  exams:           'exams',
  scenarios:       'scenarios',
  scenariosNew:    'scenarios/new',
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
  suggestions:     'suggestions',
  history:         'history',
  settings:        'settings',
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
  learningAreas:        'learning-areas',
  educationSystems:     'education-systems',
  programs:             'programs',
  tags:                 'tags',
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
