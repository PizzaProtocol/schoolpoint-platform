import { authStorageService, authEventBus } from '../services/auth';
import { PASSWORD_CHANGE_ROUTE_GUARD, ROUTES, type RoutePath } from '../../app/router/routes';
import { API_ENDPOINTS } from './endpoints';

/**
 * Endpoints that should NOT trigger a session logout on 401.
 *
 * Tier 1 — Reference/lookup APIs and infrastructure endpoints that may
 * return 401 even when the user is not authenticated (public reference
 * data, navigation tree, user context).
 *
 * Tier 2 — Content editing endpoints. A 401 here means the token
 * is invalid, but we handle it gracefully in the component
 * (show error message) rather than killing the entire session.
 * This prevents hard-refresh redirect loops.
 *
 * Rule: add BASE path prefixes (without IDs) so that
 * `startsWith` matches all sub-routes.
 */
export const LOGOUT_EXCLUDED_ENDPOINTS: readonly string[] = [
  // Tier 1: Reference / infrastructure APIs
  API_ENDPOINTS.reference.subjects,
  API_ENDPOINTS.reference.subjectTypes,
  API_ENDPOINTS.reference.learningAreas,
  API_ENDPOINTS.account.preferences,
  API_ENDPOINTS.contentContext.programs,
  '/api/v1/context',                // ContextProvider — user workspace context
  API_ENDPOINTS.navigation.tree,    // Sidebar — navigation tree
  API_ENDPOINTS.navigation.version, // Sidebar — navigation version check

  // Tier 2: Content editing — base path prefixes
  // Programs hierarchy
  API_ENDPOINTS.content.programs,                   // /api/v1/programs
  '/api/v1/program-grade-subjects',                 // program-grade-subject topics
  '/api/v1/topics',                                 // topic → lessons
  '/api/v1/lessons',                                // lessons, activities, drafts, documents
  '/api/v1/homework',                               // homework items
  // Exercise Library
  API_ENDPOINTS.content.exercises,                  // /api/v1/exercises
  // Assessment / Quiz
  API_ENDPOINTS.assessment.quizzes,                 // /api/v1/quizzes
  API_ENDPOINTS.assessment.questions,               // /api/v1/questions
  API_ENDPOINTS.assessment.tags,                    // /api/v1/tags
];

/**
 * Determines whether a 401 response should trigger a session logout.
 *
 * @param url - The URL of the failed request (from error.config.url).
 * @returns `true` if the session should be cleared and the auth event bus emitted.
 */
export function shouldLogoutOn401(url: string): boolean {
  const isReferenceApi = LOGOUT_EXCLUDED_ENDPOINTS.some((endpoint) => url.startsWith(endpoint));
  if (isReferenceApi) return false;

  const currentPath = window.location.pathname;
  const isPasswordChangePage = PASSWORD_CHANGE_ROUTE_GUARD.includes(
    currentPath as RoutePath,
  );
  const isLoginPage = currentPath === ROUTES.login;
  const wasAuthenticated = !!authStorageService.getAccessToken();

  return !isPasswordChangePage && !isLoginPage && wasAuthenticated;
}

/**
 * Clears the auth session and emits the auth event bus.
 * Call when a 401 indicates the session is invalid.
 */
export function handleSessionLogout(): void {
  console.error('[AUTH_DEBUG] LOGOUT TRIGGERED', {
    url: window.location.href,
  });
  authStorageService.clear();
  authEventBus.emit();
}