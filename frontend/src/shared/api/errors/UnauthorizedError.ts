import { ApiError } from './ApiError';

export class UnauthorizedError extends ApiError {
  constructor(message = 'Authentication required') {
    super({
      status: 401,
      code: 'UNAUTHORIZED',
      message,
      timestamp: new Date().toISOString(),
    });
    this.name = 'UnauthorizedError';
  }

  static isInstance(error: unknown): error is UnauthorizedError {
    return error instanceof UnauthorizedError;
  }
}
