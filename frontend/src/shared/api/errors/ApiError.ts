import type { ApiErrorResponse } from '../types';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly detail: string | undefined;
  public readonly timestamp: string;
  public readonly path: string | undefined;

  constructor(response: ApiErrorResponse) {
    super(response.message);
    this.name = 'ApiError';
    this.status = response.status;
    this.code = response.code;
    this.detail = response.detail;
    this.timestamp = response.timestamp;
    this.path = response.path;
  }

  static fromHttpError(status: number, message: string): ApiError {
    return new ApiError({
      status,
      code: `HTTP_${status}`,
      message,
      timestamp: new Date().toISOString(),
    });
  }

  static fromUnknown(error: unknown): ApiError {
    if (error instanceof ApiError) return error;
    if (error instanceof Error) {
      return ApiError.fromHttpError(0, error.message);
    }
    return ApiError.fromHttpError(0, String(error));
  }
}
