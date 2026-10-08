/**
 * Authentication bridge between the audio player and the existing SchoolPoint
 * HTTP infrastructure.
 *
 * The audio stream endpoint is a normal private API route: backend reads the
 * credentials from the `Authorization: Bearer` header only
 * (`JwtAuthenticationFilter`), so a bare `<audio src>` can never reach it.
 * This module therefore mirrors `ApiClient`'s request interceptor exactly —
 * the same access token source and the same school header — instead of
 * introducing a parallel auth mechanism.
 *
 * Nothing here logs or stores a token, and no token is ever placed in a URL.
 */

import { API_CONFIG } from '../api/client/apiConfig';
import { API_ENDPOINTS } from '../api/endpoints';
import { ApiError } from '../api/errors/ApiError';
import { ForbiddenError } from '../api/errors/ForbiddenError';
import { NotFoundError } from '../api/errors/NotFoundError';
import { ServerError } from '../api/errors/ServerError';
import { UnauthorizedError } from '../api/errors/UnauthorizedError';
import { forbiddenErrorBus } from '../api/forbidden-error-handler';
import { handleSessionLogout, shouldLogoutOn401 } from '../api/session-error-handler';
import { useContextStore } from '../context/context.store';
import { authStorageService } from '../services/auth';

/**
 * Resolves a registry endpoint against the configured API base URL. Matches
 * the `${API_CONFIG.baseURL}${endpoint}` convention used by
 * `useLessonAutosave`, plus trailing-slash normalization.
 */
export function resolveStreamUrl(assetUuid: string): string {
  return `${API_CONFIG.baseURL.replace(/\/+$/, '')}${assetStreamPath(assetUuid)}`;
}

/** Endpoint path without the API origin — the form error handlers expect. */
export function assetStreamPath(assetUuid: string): string {
  return API_ENDPOINTS.content.assetStream(assetUuid);
}

/**
 * Builds the authenticated request headers for a media-range fetch.
 *
 * @throws {UnauthorizedError} when no access token is present — a request
 * without credentials would only earn an opaque 401 from the backend.
 */
export function buildStreamHeaders(): Record<string, string> {
  const token = authStorageService.getAccessToken();
  if (!token) {
    throw new UnauthorizedError();
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    // Explicitly ask for the raw byte stream; the backend answers 200 without
    // a Range header and 206 for a single valid range.
    Accept: 'audio/*,*/*;q=0.8',
  };

  const schoolId = useContextStore.getState().execution.school?.id;
  if (schoolId != null) {
    headers['X-School-Id'] = String(schoolId);
  }

  return headers;
}

/**
 * Maps a media-stream HTTP failure onto the project's typed error hierarchy
 * and reproduces `ApiClient`'s response-interceptor side effects, so an expired
 * session behaves exactly as it does for every other API call.
 *
 * @param path Endpoint path, matching what `ApiClient` passes to
 * {@link shouldLogoutOn401} (exclusions are matched with `startsWith`).
 */
export function toStreamHttpError(path: string, status: number, statusText?: string): ApiError {
  const detail = statusText ? `HTTP ${status} ${statusText}` : `HTTP ${status}`;

  if (status === 401) {
    if (shouldLogoutOn401(path)) {
      handleSessionLogout();
    }
    return new UnauthorizedError(detail);
  }

  if (status === 403) {
    const error = new ForbiddenError({
      message: detail,
      requestMethod: 'GET',
      requestPath: path,
    });
    forbiddenErrorBus.emit({
      message: error.message,
      requiredPermission: error.requiredPermission,
      requestMethod: error.requestMethod,
      requestPath: error.requestPath,
      requestId: error.requestId,
    });
    return error;
  }

  if (status === 404) return new NotFoundError(detail);
  if (status >= 500) return new ServerError(detail, status);
  return ApiError.fromHttpError(status, detail);
}