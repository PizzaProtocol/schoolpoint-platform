import axios, {
  type AxiosInstance,
  type AxiosRequestConfig,
  type AxiosResponse,
} from 'axios';

import { API_CONFIG } from './apiConfig';
import { ApiError } from '../errors/ApiError';
import { UnauthorizedError } from '../errors/UnauthorizedError';
import { ForbiddenError } from '../errors/ForbiddenError';
import { NotFoundError } from '../errors/NotFoundError';
import { ConflictError } from '../errors/ConflictError';
import { ValidationError } from '../errors/ValidationError';
import { RateLimitError } from '../errors/RateLimitError';
import { ServerError } from '../errors/ServerError';
import { authStorageService } from '../../services/auth';
import { API_ENDPOINTS } from '../endpoints';
import { useContextStore } from '../../context/context.store';
import { shouldLogoutOn401, handleSessionLogout } from '../session-error-handler';
import { tryUnwrap } from '../response-unwrapper';
import { forbiddenErrorBus } from '../forbidden-error-handler';

import type { RequestOptions } from '../types';
import type { ValidationErrorResponse } from '../types';

export interface ApiResponseWithMeta<T> {
  data: T;
  headers: Record<string, unknown>;
}

const CONTEXT_FREE_ENDPOINTS: readonly string[] = [
  API_ENDPOINTS.identity.login,
  API_ENDPOINTS.identity.me,
  API_ENDPOINTS.context.get,
];

export function parseErrorData(data: unknown, httpStatus?: number): ValidationErrorResponse {
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    return {
      status: httpStatus ?? (typeof obj.status === 'number' ? obj.status : 0),
      code: typeof obj.code === 'string' ? obj.code : 'UNKNOWN',
      message: typeof obj.message === 'string' ? obj.message : 'Unknown error',
      detail: typeof obj.detail === 'string' ? obj.detail : undefined,
      timestamp: typeof obj.timestamp === 'string' ? obj.timestamp : new Date().toISOString(),
      path: typeof obj.path === 'string' ? obj.path : undefined,
      fieldErrors: Array.isArray(obj.fieldErrors) ? obj.fieldErrors : undefined,
      existingDraftId: typeof obj.existingDraftId === 'number' ? obj.existingDraftId : undefined,
    };
  }
  return {
    status: httpStatus ?? 0,
    code: 'UNKNOWN',
    message: 'Unknown error',
    timestamp: new Date().toISOString(),
  };
}

export function createTypedError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? 0;
    const data = error.response?.data;
    const parsed = parseErrorData(data, status);

    if (status === 401) return new UnauthorizedError(parsed.message);
    if (status === 403) return new ForbiddenError(parsed);
    if (status === 404) return new NotFoundError(parsed.message);
    if (status === 409) return new ConflictError(parsed.message, parsed.code, parsed.existingDraftId);
    if (status === 422) {
      const validationData = parsed as ValidationErrorResponse;
      return new ValidationError(parsed.message, validationData.fieldErrors ?? []);
    }
    if (status === 429) {
      const retryAfter = Number(error.response?.headers?.['retry-after'] ?? 60);
      return new RateLimitError(retryAfter, parsed.message);
    }
    if (status >= 500) return new ServerError(parsed.message, status);

    return new ApiError(parsed);
  }

  return ApiError.fromUnknown(error);
}

function buildRequestConfig(options?: RequestOptions): AxiosRequestConfig {
  const config: AxiosRequestConfig = {};
  if (options?.signal) config.signal = options.signal;
  if (options?.timeout) config.timeout = options.timeout;
  if (options?.responseType) config.responseType = options.responseType;
  if (options?.headers) config.headers = options.headers;
  if (options?.params) {
    const cleaned: Record<string, string> = {};
    for (const [key, value] of Object.entries(options.params)) {
      if (value !== undefined && value !== null) {
        cleaned[key] = String(value);
      }
    }
    config.params = cleaned;
  }
  if (options?.data !== undefined) {
    config.data = options.data;
  }
  return config;
}

class ApiClient {
  private readonly client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: API_CONFIG.baseURL,
      timeout: API_CONFIG.timeout,
      headers: { 'Content-Type': 'application/json' },
    });

    this.client.interceptors.request.use(
      (config) => {
        const token = authStorageService.getAccessToken();
        const url = config.url ?? '';

        if (url !== API_ENDPOINTS.identity.login && token && config.headers) {
          config.headers.Authorization = `Bearer ${token}`;
        }

        if (config.headers && !CONTEXT_FREE_ENDPOINTS.includes(url)) {
          const state = useContextStore.getState();
          if (state.execution.school?.id) {
            config.headers['X-School-Id'] = String(state.execution.school.id);
          }
        }

        return config;
      },
      (error) => Promise.reject(createTypedError(error)),
    );

    this.client.interceptors.response.use(
      (response: AxiosResponse) => {
        response.data = tryUnwrap(response.data);
        return response;
      },
      (error) => {
        if (axios.isAxiosError(error) && error.config?.url?.includes('/versions/') && error.response) {
          const reqBody = error.config.data ? String(error.config.data).substring(0, 2000) : '(empty)';
          const resBody = error.response.data ? JSON.stringify(error.response.data).substring(0, 2000) : '(empty)';
          console.error(
            `[TaskEditor DIAGNOSTIC] ${error.config.method?.toUpperCase()} ${error.config.url}\n` +
            `status: ${error.response.status}\n` +
            `request body: ${reqBody}\n` +
            `response body: ${resBody}`,
          );
        }
        const typedError = createTypedError(error);

        if (typedError instanceof UnauthorizedError) {
          const url = axios.isAxiosError(error) ? error.config?.url ?? '' : '';
          if (shouldLogoutOn401(url)) {
            handleSessionLogout();
          }
        } else if (typedError instanceof ForbiddenError) {
          forbiddenErrorBus.emit({
            message: typedError.message,
            requiredPermission: typedError.requiredPermission,
            requestMethod: typedError.requestMethod,
            requestPath: typedError.requestPath,
            requestId: typedError.requestId,
          });
        }

        return Promise.reject(typedError);
      },
    );
  }

  async get<T>(url: string, options?: RequestOptions): Promise<T> {
    const config = buildRequestConfig(options);
    if (options?.skipAuth && config.headers) {
      delete config.headers.Authorization;
    }
    const response = await this.client.get<T>(url, config);
    return response.data;
  }

  async post<T>(url: string, data?: unknown, options?: RequestOptions): Promise<T> {
    const config = buildRequestConfig(options);
    const response = await this.client.post<T>(url, data, config);
    return response.data;
  }

  async put<T>(url: string, data?: unknown, options?: RequestOptions): Promise<T> {
    const config = buildRequestConfig(options);
    const response = await this.client.put<T>(url, data, config);
    return response.data;
  }

  /**
   * PUT that also returns response headers (needed for optimistic-locking
   * `ETag` parsing, e.g. PDF document saves). `put` stays unchanged.
   */
  async putWithMeta<T>(url: string, data?: unknown, options?: RequestOptions): Promise<ApiResponseWithMeta<T>> {
    const config = buildRequestConfig(options);
    const response = await this.client.put<T>(url, data, config);
    return {
      data: response.data,
      headers: response.headers as unknown as Record<string, unknown>,
    };
  }

  async patch<T>(url: string, data?: unknown, options?: RequestOptions): Promise<T> {
    const config = buildRequestConfig(options);
    const response = await this.client.patch<T>(url, data, config);
    return response.data;
  }

  async delete<T = void>(url: string, options?: RequestOptions): Promise<T> {
    const config = buildRequestConfig(options);
    const response = await this.client.delete<T>(url, config);
    return response.data;
  }

  async upload<T>(url: string, formData: FormData, options?: RequestOptions): Promise<T> {
    const config = buildRequestConfig(options);
    const headers = { 'Content-Type': 'multipart/form-data', ...config.headers };
    const response = await this.client.post<T>(url, formData, { ...config, headers });
    return response.data;
  }

  async uploadPut<T>(url: string, formData: FormData, options?: RequestOptions): Promise<T> {
    const config = buildRequestConfig(options);
    const headers = { 'Content-Type': 'multipart/form-data', ...config.headers };
    const response = await this.client.put<T>(url, formData, { ...config, headers });
    return response.data;
  }

  async download(url: string, filename?: string, options?: RequestOptions): Promise<Blob> {
    const config = buildRequestConfig({
      ...options,
      responseType: 'blob',
    });
    const response = await this.client.get<Blob>(url, config);
    if (filename) {
      const disposition = response.headers['content-disposition'];
      const match = disposition?.match(/filename="?(.+?)"?$/);
      const resolvedFilename = filename || match?.[1] || 'download';
      const blob = new Blob([response.data]);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = resolvedFilename;
      link.click();
      URL.revokeObjectURL(link.href);
    }
    return response.data;
  }
}

export const apiClient = new ApiClient();
