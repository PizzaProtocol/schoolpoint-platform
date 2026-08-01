import { ApiError } from './ApiError';
import type { ApiErrorResponse } from '../types';

export class ForbiddenError extends ApiError {
  public readonly requiredPermission?: string;
  public readonly requestMethod?: string;
  public readonly requestPath?: string;
  public readonly requestId?: string;

  constructor(response?: Partial<ApiErrorResponse>) {
    super({
      status: 403,
      code: response?.code ?? 'FORBIDDEN',
      message: response?.message ?? 'Access denied',
      timestamp: response?.timestamp ?? new Date().toISOString(),
      detail: response?.detail,
      path: response?.path,
    });
    this.name = 'ForbiddenError';
    this.requiredPermission = response?.requiredPermission;
    this.requestMethod = response?.requestMethod;
    this.requestPath = response?.requestPath;
    this.requestId = response?.requestId;
  }

  static isInstance(error: unknown): error is ForbiddenError {
    return error instanceof ForbiddenError;
  }
}
