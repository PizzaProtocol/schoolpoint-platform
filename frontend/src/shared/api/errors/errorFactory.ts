import axios from 'axios';
import { ApiError } from './ApiError';
import { UnauthorizedError } from './UnauthorizedError';
import { ForbiddenError } from './ForbiddenError';
import { NotFoundError } from './NotFoundError';
import { ConflictError } from './ConflictError';
import { ValidationError } from './ValidationError';
import { RateLimitError } from './RateLimitError';
import { ServerError } from './ServerError';
import type { ApiErrorResponse, ValidationErrorResponse } from '../types';

function parseErrorData(data: unknown): ApiErrorResponse {
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    return {
      status: typeof obj.status === 'number' ? obj.status : 0,
      code: typeof obj.code === 'string' ? obj.code : 'UNKNOWN',
      message: typeof obj.message === 'string' ? obj.message : 'Unknown error',
      detail: typeof obj.detail === 'string' ? obj.detail : undefined,
      timestamp: typeof obj.timestamp === 'string' ? obj.timestamp : new Date().toISOString(),
      path: typeof obj.path === 'string' ? obj.path : undefined,
      existingDraftId: typeof obj.existingDraftId === 'number' ? obj.existingDraftId : undefined,
    };
  }
  return {
    status: 0,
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
    const parsed = parseErrorData(data);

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
