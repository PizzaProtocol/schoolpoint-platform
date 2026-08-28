import { authStorageService, authEventBus } from '../services/auth';
import { PASSWORD_CHANGE_ROUTE_GUARD, ROUTES, type RoutePath } from '../../app/router/routes';
import { API_ENDPOINTS } from './endpoints';

/**
 * Endpoints that should NOT trigger a session logout on 401.
 * These are reference/lookup APIs that may return 401 even
 * when the user is not authenticated (public reference data).
 */
export const LOGOUT_EXCLUDED_ENDPOINTS: readonly string[] = [
  API_ENDPOINTS.reference.subjects,
  API_ENDPOINTS.reference.subjectTypes,
  API_ENDPOINTS.reference.learningAreas,
  API_ENDPOINTS.account.preferences,
  API_ENDPOINTS.contentContext.programs,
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