import axios from 'axios';
import type { InternalAxiosRequestConfig } from 'axios';
import { authStorageService } from '../../../shared/services/auth';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export class DeveloperSessionUnavailableError extends Error {
  readonly status: number;
  constructor(
    message: string,
    status: number,
  ) {
    super(message);
    this.name = 'DeveloperSessionUnavailableError';
    this.status = status;
  }
}

/**
 * Isolated axios instance for Developer API.
 *
 * The global `axiosClient` in shared/api has a response interceptor that
 * clears auth storage on any 401 response. Developer API endpoints may
 * return 401/403 when the developer session is unavailable — this should
 * NOT trigger a user logout.
 *
 * This instance:
 * - Uses the same base URL and auth token injection
 * - Has its OWN response interceptor that converts 401/403 →
 *   DeveloperSessionUnavailableError without touching auth storage
 * - Does NOT inherit the global interceptor's destructive 401 handling
 */
export const developerAxiosClient = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

developerAxiosClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = authStorageService.getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

developerAxiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    if (status === 401 || status === 403) {
      return Promise.reject(
        new DeveloperSessionUnavailableError(
          `Developer session unavailable (HTTP ${status})`,
          status ?? 0,
        ),
      );
    }
    return Promise.reject(error);
  },
);
