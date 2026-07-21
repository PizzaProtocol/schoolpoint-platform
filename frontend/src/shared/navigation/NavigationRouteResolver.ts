import { NavigationTarget } from './NavigationTarget';

/**
 * ── Workspace-aware navigation route resolver ──────────────────────────
 *
 * Architecture:  Workspace + NavigationTarget = Route
 *
 * Two categories of targets:
 *
 *   1. Workspace-relative targets
 *      Route = {workspacePrefix}{suffix}
 *      Example: USERS in "system" workspace → "/system/users"
 *
 *   2. Cross-workspace (absolute) targets
 *      Route is fixed regardless of workspace.
 *      Example: SYSTEM_HEALTH → always "/system/system-health"
 */

/* ═══════════════════════════════════════════════════════════════════════════
   Workspace URL prefixes
   ═══════════════════════════════════════════════════════════════════════════ */

const WORKSPACE_PREFIXES: Record<string, string> = {
  system: '/system',
  admin: '/admin',
  content: '/content',
  teacher: '/teacher',
  student: '/student',
  parent: '/parent',
};

/* ═══════════════════════════════════════════════════════════════════════════
   Workspace-relative target suffixes
   Route = {workspacePrefix}{suffix}
   ═══════════════════════════════════════════════════════════════════════════ */

const TARGET_SUFFIX: Partial<Record<NavigationTarget, string>> = {
  // ── Shared across workspaces ────────────────────────────────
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

  // ── Platform admin ──────────────────────────────────────────
  [NavigationTarget.INVITATIONS]: '/invitations',
  [NavigationTarget.ORGANIZATIONS]: '/organizations',
  [NavigationTarget.SCHOOLS]: '/schools',
  [NavigationTarget.CLASSES]: '/classes',
  [NavigationTarget.REFERENCE_SUBJECTS]: '/reference/subjects',
  [NavigationTarget.REFERENCE_SCHOOLS]: '/reference/schools',
  [NavigationTarget.REFERENCE_GRADES]: '/reference/grades',
  [NavigationTarget.SUBJECT_TYPES]: '/reference/subject-types',
  [NavigationTarget.SUBJECT_CATEGORIES]: '/reference/subject-categories',
  [NavigationTarget.REFERENCE_LEARNING_AREAS]: '/reference/learning-areas',
  [NavigationTarget.LEARNING_AREAS]: '/reference/learning-areas',
  [NavigationTarget.EDUCATION_AREAS]: '/reference/education-areas',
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

  // ── Content studio ──────────────────────────────────────────
  [NavigationTarget.CONTENT_DASHBOARD]: '',
  [NavigationTarget.CONTENT_SUBJECTS]: '/subjects',
  [NavigationTarget.CONTENT_TOPICS]: '/topics',
  [NavigationTarget.CONTENT_TOPIC_REQUESTS]: '/topic-requests',
  [NavigationTarget.CONTENT_LESSONS]: '/lessons',
  [NavigationTarget.CONTENT_EXERCISES]: '/exercises',
  [NavigationTarget.CONTENT_QUESTIONS]: '/questions',
  [NavigationTarget.CONTENT_TESTS]: '/tests',
  [NavigationTarget.CONTENT_SCENARIOS]: '/scenarios',
  [NavigationTarget.CONTENT_EXAMS]: '/exams',
  [NavigationTarget.LIBRARY]: '/library',
  [NavigationTarget.CHARACTERS]: '/characters',
  [NavigationTarget.IMAGES]: '/images',
  [NavigationTarget.VIDEOS]: '/videos',
  [NavigationTarget.AUDIO]: '/audio',
  [NavigationTarget.DRAFTS]: '/drafts',
  [NavigationTarget.REVIEW]: '/review',
  [NavigationTarget.PUBLISHED]: '/published',
  [NavigationTarget.ARCHIVE]: '/archive',
  [NavigationTarget.COVERAGE]: '/coverage',
  [NavigationTarget.USAGE]: '/usage',
  [NavigationTarget.RECOMMENDATIONS]: '/recommendations',
  [NavigationTarget.COURSES]: '/courses',
  [NavigationTarget.CHAPTERS]: '/chapters',
  [NavigationTarget.ACTIVITIES]: '/activities',

  // ── Assessment (legacy, content workspace) ─────────────────
  [NavigationTarget.QUESTION_BANK]: '/questions',
  [NavigationTarget.CREATE_QUESTION]: '/questions/new',
  [NavigationTarget.QUIZZES]: '/tests',
  [NavigationTarget.EXAMS]: '/exams',
  [NavigationTarget.SECTIONS]: '/sections',
};

/* ═══════════════════════════════════════════════════════════════════════════
   Cross-workspace (absolute) targets
   ═══════════════════════════════════════════════════════════════════════════ */

const TARGET_ABSOLUTE: Partial<Record<NavigationTarget, string>> = {
  [NavigationTarget.SYSTEM_HEALTH]: '/system/system-health',
  [NavigationTarget.PERMISSIONS]: '/system/permissions',
  [NavigationTarget.ROLE_ASSIGNMENT]: '/system/role-assignment',
  [NavigationTarget.CURRICULUM]: '/content/curriculum',
  [NavigationTarget.PROGRAMS]: '/content/programs',
};

/* ═══════════════════════════════════════════════════════════════════════════
   Per-workspace reverse maps (route → target), built once and cached.
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Extract a workspace prefix from a target name.
 * E.g., CONTENT_DASHBOARD → 'content', STUDENT_PROFILE → 'student'.
 * Returns null for generic targets without a workspace prefix.
 */
function extractTargetWorkspace(targetStr: string): string | null {
  const underscoreIdx = targetStr.indexOf('_');
  if (underscoreIdx === -1) return null;
  const candidate = targetStr.slice(0, underscoreIdx).toLowerCase();
  if (candidate in WORKSPACE_PREFIXES) return candidate;
  if (candidate === 'sys') return 'system';
  return null;
}

let workspaceRouteMaps: Record<string, Record<string, NavigationTarget>> | null = null;

function getWorkspaceRouteMaps(): Record<string, Record<string, NavigationTarget>> {
  if (workspaceRouteMaps) return workspaceRouteMaps;

  const maps: Record<string, Record<string, NavigationTarget>> = {};

  for (const [wsId, prefix] of Object.entries(WORKSPACE_PREFIXES)) {
    const map: Record<string, NavigationTarget> = {};

    // 1) Workspace-specific targets first (e.g. CONTENT_DASHBOARD → content only)
    for (const [targetStr, suffix] of Object.entries(TARGET_SUFFIX)) {
      if (suffix === undefined) continue;
      const target = targetStr as NavigationTarget;
      const targetWs = extractTargetWorkspace(targetStr);
      if (!targetWs || targetWs !== wsId) continue;
      map[prefix + suffix] = target;
    }

    // 2) Shared targets (no workspace prefix) — safe to add, won't override specific ones
    for (const [targetStr, suffix] of Object.entries(TARGET_SUFFIX)) {
      if (suffix === undefined) continue;
      const target = targetStr as NavigationTarget;
      const targetWs = extractTargetWorkspace(targetStr);
      if (targetWs) continue;
      const route = prefix + suffix;
      if (!(route in map)) {
        map[route] = target;
      }
    }

    // 3) Absolute targets (same for all workspaces)
    for (const [targetStr, route] of Object.entries(TARGET_ABSOLUTE)) {
      if (route) map[route] = targetStr as NavigationTarget;
    }

    maps[wsId] = map;
  }

  workspaceRouteMaps = maps;
  return maps;
}

/* ═══════════════════════════════════════════════════════════════════════════
   Public API
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Resolve a NavigationTarget to a URL path.
 *
 * - Cross-workspace targets (e.g. SYSTEM_HEALTH) always return the same path.
 * - Workspace-relative targets (e.g. USERS) return `/{workspacePrefix}{suffix}`.
 * - Returns null for relative targets when workspaceId is omitted.
 */
export function resolveNavigationTarget(
  target: NavigationTarget | null | undefined,
  workspaceId?: string,
): string | null {
  if (target == null) return null;
  const normalized = target.toUpperCase() as NavigationTarget;
  const absoluteRoute = TARGET_ABSOLUTE[normalized];
  if (absoluteRoute) return absoluteRoute;

  if (workspaceId) {
    const prefix = WORKSPACE_PREFIXES[workspaceId];
    const suffix = TARGET_SUFFIX[normalized];
    if (prefix && suffix !== undefined) {
      return prefix + suffix;
    }
  }

  return null;
}

/**
 * Resolve a URL pathname back to the matching NavigationTarget.
 *
 * Uses the workspace context (either explicit or inferred from the pathname)
 * to disambiguate targets that share the same suffix across workspaces
 * (e.g. DASHBOARD vs CONTENT_DASHBOARD).
 */
export function resolveActiveTarget(
  pathname: string,
  workspaceId?: string,
): NavigationTarget | null {
  const wsId = workspaceId ?? Object.entries(WORKSPACE_PREFIXES).find(
    ([, prefix]) => pathname === prefix || pathname.startsWith(prefix + '/'),
  )?.[0];

  if (!wsId) return null;

  const maps = getWorkspaceRouteMaps();
  const wsMap = maps[wsId];
  if (!wsMap) return null;

  const sorted = Object.keys(wsMap).sort((a, b) => b.length - a.length);

  for (const route of sorted) {
    if (pathname === route || pathname.startsWith(route + '/')) {
      return wsMap[route];
    }
  }

  return null;
}
