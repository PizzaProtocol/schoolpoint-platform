import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { authStorageService } from '../services/auth';
import { API_ENDPOINTS } from './endpoints';
import { useContextStore } from '../context/context.store';
import { tryUnwrap } from './response-unwrapper';
import { shouldLogoutOn401, handleSessionLogout } from './session-error-handler';

/**
 * Базовый URL для API.
 *
 * В development режиме Vite проксирует запросы /api/* к backend.
 * В production режиме VITE_API_BASE_URL задаёт полный URL (например,
 * https://api.schoolpoint.ru).
 *
 * По умолчанию — пустая строка, что означает "текущий origin".
 * В development это localhost:3000 → Vite proxy → localhost:8080.
 */
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

/**
 * Active education system ID for `X-Education-System` header.
 * Set by EducationSystemRouteContext when a system-scoped route is active.
 * Uses a module-level variable instead of context to avoid circular deps.
 */
let currentEducationSystemId: number | null = null;

export const setActiveEducationSystemId = (id: number | null): void => {
  currentEducationSystemId = id;
};

export const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Endpoints that should NOT receive tenant context headers (X-Tenant, X-School-Id).
 * These are called before or without an active context.
 */
const CONTEXT_FREE_ENDPOINTS: readonly string[] = [
  API_ENDPOINTS.identity.login,
  API_ENDPOINTS.identity.me,
  API_ENDPOINTS.context.get,
];

axiosClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = authStorageService.getAccessToken();

    // Skip Authorization header for login endpoint — sending a stale/expired
    // token would cause the backend to reject the request with 401 before
    // the credentials are even evaluated.
    if (config.url === API_ENDPOINTS.identity.login) {
      return config;
    }

    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Attach multi-tenant context headers from the context store.
    // Endpoints in CONTEXT_FREE_ENDPOINTS are excluded — they are called
    // before or without an active context.
    if (config.headers && !CONTEXT_FREE_ENDPOINTS.includes(config.url ?? '')) {
      const state = useContextStore.getState();
      if (state.tenant?.code) {
        config.headers['X-Tenant'] = state.tenant.code;
      }
      if (state.school?.id) {
        config.headers['X-School-Id'] = String(state.school.id);
      }
      if (currentEducationSystemId != null) {
        config.headers['X-Education-System'] = String(currentEducationSystemId);
      }
    }

    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

/**
 * Response interceptor.
 *
 * Status handling matrix:
 *
 *   401 Unauthorized
 *     - If the user is not authenticated (no token in storage), this
 *       is an EXPECTED outcome of a failed login attempt or a request
 *       that does not require auth. We MUST NOT clear storage or emit
 *       the auth event bus: doing so would (a) log the user out of an
 *       already-empty session, (b) trigger ProtectedRoute to navigate
 *       to /login from a page that is already /login, and (c) on the
 *       freshly-authenticated post-login window, wipe the brand-new
 *       access token before /api/v1/identity/me has finished loading.
 *     - If the user IS authenticated, the session is genuinely
 *       invalid/expired. We clear storage and emit the event bus so
 *       ProtectedRoute can route the user to /login.
 *     - The password-change routes are special-cased so the user can
 *       retry the flow without being logged out.
 *
 *   403 Forbidden
 *     - The user IS authenticated but lacks permission. We do NOT
 *       clear storage — the session is still valid. The actual UI
 *       redirect to /access-denied is handled by PermissionGuard /
 *       WorkspaceAccessGuard when the protected content is rendered.
 *
 *   other 4xx/5xx
 *     - Logged for diagnostics and forwarded to the caller.
 */
axiosClient.interceptors.response.use(
  (response) => {
    response.data = tryUnwrap(response.data);
    return response;
  },
  (error: AxiosError) => {
    const status = error.response?.status;
    const url = error.config?.url ?? '';

    if (status === 401 && shouldLogoutOn401(url)) {
      handleSessionLogout();
    }

    return Promise.reject(error);
  }
);
