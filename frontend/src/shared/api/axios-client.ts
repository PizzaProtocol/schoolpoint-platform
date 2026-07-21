import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { authStorageService, authEventBus } from '../services/auth';
import { PASSWORD_CHANGE_ROUTE_GUARD, ROUTES, type RoutePath } from '../../app/router/routes';
import { API_ENDPOINTS } from './endpoints';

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

export const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Response envelope unwrapper.
 *
 * Some backend endpoints wrap their payload inside a single-key envelope
 * (e.g. `{ data: { ... } }`, `{ user: { ... } }`, `{ payload: { ... } }`,
 * `{ result: { ... } }`). When the wrapped object itself looks like a
 * domain entity (has an `id` field) and the envelope key is a known
 * container, we transparently unwrap it so callers can treat the
 * response as the entity itself.
 *
 * Endpoints that INTENTIONALLY return an envelope (e.g. `{ accessToken,
 * user }` from /auth/login) keep their shape because the unwrapper
 * refuses to unwrap objects whose only plausible entity-fields are
 * siblings of structural fields like `accessToken`. Concretely: the
 * unwrapper only peels a layer if the candidate has a primitive `id`
 * AND the candidate is the ONLY plausible entity in the envelope.
 */
const ENVELOPE_KEYS = ['data', 'user', 'payload', 'result', 'body'] as const;
const ENTITY_FIELDS = ['id', 'roleId', 'username', 'email'] as const;

function tryUnwrap(raw: unknown): unknown {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return raw;
  }
  const obj = raw as Record<string, unknown>;

  const hasEntityId = typeof obj.id === 'number' || typeof obj.id === 'string';
  const hasAccessToken = typeof obj.accessToken === 'string';
  const hasToken = typeof obj.token === 'string' || typeof obj.accessToken === 'string';

  // Login-shape envelope: { accessToken, tokenType, user, ... } — keep as-is.
  if (hasAccessToken && hasEntityId) {
    return raw;
  }

  // If the response already has entity fields at the top, do nothing.
  if (hasEntityId) {
    return raw;
  }

  // Try known envelope keys; unwrap the FIRST one that contains an entity.
  for (const key of ENVELOPE_KEYS) {
    const candidate = obj[key];
    if (
      candidate !== null &&
      typeof candidate === 'object' &&
      !Array.isArray(candidate)
    ) {
      const c = candidate as Record<string, unknown>;
      const candidateHasId =
        typeof c.id === 'number' || typeof c.id === 'string' ||
        typeof c.roleId === 'number';
      const candidateHasEntity =
        ENTITY_FIELDS.some((f) => f in c) && !hasToken;
      if (candidateHasId && candidateHasEntity) {
        return candidate;
      }
    }
  }

  return raw;
}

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
    // Apply the unwrapper BEFORE the caller sees response.data.
    response.data = tryUnwrap(response.data);
    return response;
  },
  (error: AxiosError) => {
    const status = error.response?.status;
    const url = error.config?.url ?? '';

    if (status === 401) {
      const isReferenceApi =
        url.startsWith('/api/v1/subjects') || url.startsWith('/api/v1/subject-types') || url.startsWith('/api/v1/learning-areas');
      const currentPath = window.location.pathname;
      const isPasswordChangePage = PASSWORD_CHANGE_ROUTE_GUARD.includes(
        currentPath as RoutePath,
      );
      const isLoginPage = currentPath === ROUTES.login;
      const wasAuthenticated = !!authStorageService.getAccessToken();

      if (
        !isReferenceApi &&
        !isPasswordChangePage &&
        !isLoginPage &&
        wasAuthenticated
      ) {
        authStorageService.clear();
        authEventBus.emit();
      }
    }

    return Promise.reject(error);
  }
);
