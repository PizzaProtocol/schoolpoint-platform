import { ROUTES, NAV_SUFFIXES, NAV_ABSOLUTE } from '../../app/router/routes';
import { NavigationTarget } from './NavigationTarget';

type WorkspaceKey =
  | 'system'
  | 'admin'
  | 'content'
  | 'teacher'
  | 'student'
  | 'parent';

const WORKSPACE_PREFIXES: Record<WorkspaceKey, string> = {
  system: ROUTES.system,
  admin: ROUTES.admin,
  content: ROUTES.content,
  teacher: ROUTES.teacher,
  student: ROUTES.student,
  parent: ROUTES.parent,
};

const TARGET_SUFFIX: Partial<Record<NavigationTarget, string>> = NAV_SUFFIXES;
const TARGET_ABSOLUTE: Partial<Record<NavigationTarget, string>> = NAV_ABSOLUTE;

/**
 * Explicit mapping of NavigationTarget → workspace(s).
 *
 * Targets NOT listed here are treated as shared and are available
 * in every workspace.
 */
const NAV_TARGET_WORKSPACE: Partial<Record<NavigationTarget, readonly WorkspaceKey[]>> = {
  [NavigationTarget.SYS_DASHBOARD]: ['system'],
  [NavigationTarget.SYSTEM_HEALTH]: ['system'],
  [NavigationTarget.ROLE_ASSIGNMENT]: ['system'],
  [NavigationTarget.PERMISSIONS]: ['system'],
  [NavigationTarget.ADMIN_STATISTICS]: ['admin'],
  [NavigationTarget.CONTENT_DASHBOARD]: ['content'],
  [NavigationTarget.CONTENT_SUBJECTS]: ['content'],
  [NavigationTarget.CONTENT_TOPICS]: ['content'],
  [NavigationTarget.CONTENT_TOPIC_REQUESTS]: ['content'],
  [NavigationTarget.CONTENT_LESSONS]: ['content'],
  [NavigationTarget.CONTENT_EXERCISES]: ['content'],
  [NavigationTarget.CONTENT_QUESTIONS]: ['content'],
  [NavigationTarget.CONTENT_TESTS]: ['content'],
  [NavigationTarget.CONTENT_SCENARIOS]: ['content'],
  [NavigationTarget.CONTENT_EXAMS]: ['content'],
  [NavigationTarget.LIBRARY]: ['content'],
  [NavigationTarget.CHARACTERS]: ['content'],
  [NavigationTarget.IMAGES]: ['content'],
  [NavigationTarget.VIDEOS]: ['content'],
  [NavigationTarget.AUDIO]: ['content'],
  [NavigationTarget.DRAFTS]: ['content'],
  [NavigationTarget.REVIEW]: ['content'],
  [NavigationTarget.PUBLISHED]: ['content'],
  [NavigationTarget.ARCHIVE]: ['content'],
  [NavigationTarget.COVERAGE]: ['content'],
  [NavigationTarget.USAGE]: ['content'],
  [NavigationTarget.RECOMMENDATIONS]: ['content'],
  [NavigationTarget.COURSES]: ['content'],
  [NavigationTarget.CHAPTERS]: ['content'],
  [NavigationTarget.ACTIVITIES]: ['content'],
  [NavigationTarget.QUESTION_BANK]: ['content'],
  [NavigationTarget.CREATE_QUESTION]: ['content'],
  [NavigationTarget.QUIZZES]: ['content'],
  [NavigationTarget.EXAMS]: ['content'],
  [NavigationTarget.SECTIONS]: ['content'],
};

interface WorkspaceRouteMap {
  routeToTarget: Record<string, NavigationTarget>;
  sortedRoutes: string[];
}

let workspaceCache: Record<string, WorkspaceRouteMap> | null = null;

function buildWorkspaceMaps(): Record<string, WorkspaceRouteMap> {
  const maps: Record<string, WorkspaceRouteMap> = {};

  for (const [wsId, prefix] of Object.entries(WORKSPACE_PREFIXES)) {
    const routeToTarget: Record<string, NavigationTarget> = {};

    for (const [targetStr, suffix] of Object.entries(TARGET_SUFFIX)) {
      if (suffix === undefined) continue;
      const target = targetStr as NavigationTarget;
      const workspaces = NAV_TARGET_WORKSPACE[target];
      if (workspaces && workspaces.includes(wsId as WorkspaceKey)) {
        routeToTarget[prefix + suffix] = target;
      }
    }

    for (const [targetStr, suffix] of Object.entries(TARGET_SUFFIX)) {
      if (suffix === undefined) continue;
      const target = targetStr as NavigationTarget;
      if (NAV_TARGET_WORKSPACE[target]) continue;
      const route = prefix + suffix;
      if (!(route in routeToTarget)) {
        routeToTarget[route] = target;
      }
    }

    for (const [targetStr, route] of Object.entries(TARGET_ABSOLUTE)) {
      if (route) routeToTarget[route] = targetStr as NavigationTarget;
    }

    maps[wsId] = {
      routeToTarget,
      sortedRoutes: Object.keys(routeToTarget).sort((a, b) => b.length - a.length),
    };
  }

  return maps;
}

function getWorkspaceMaps(): Record<string, WorkspaceRouteMap> {
  if (!workspaceCache) {
    workspaceCache = buildWorkspaceMaps();
  }
  return workspaceCache;
}

export function resolveNavigationTarget(
  target: NavigationTarget | null | undefined,
  workspaceId?: string,
): string | null {
  if (target == null) return null;
  const absoluteRoute = TARGET_ABSOLUTE[target];
  if (absoluteRoute) return absoluteRoute;

  if (workspaceId) {
    const prefix = WORKSPACE_PREFIXES[workspaceId as WorkspaceKey];
    const suffix = TARGET_SUFFIX[target];
    if (prefix && suffix !== undefined) {
      return prefix + suffix;
    }
  }

  return null;
}

export function resolveActiveTarget(
  pathname: string,
  workspaceId?: string,
): NavigationTarget | null {
  const wsId = workspaceId ?? Object.entries(WORKSPACE_PREFIXES).find(
    ([, prefix]) => pathname === prefix || pathname.startsWith(prefix + '/'),
  )?.[0];

  if (!wsId) return null;

  const maps = getWorkspaceMaps();
  const wsMap = maps[wsId];
  if (!wsMap) return null;

  for (const route of wsMap.sortedRoutes) {
    if (pathname === route || pathname.startsWith(route + '/')) {
      return wsMap.routeToTarget[route];
    }
  }

  return null;
}
