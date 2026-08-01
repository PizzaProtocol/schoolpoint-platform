import { ApiError } from './ApiError';

export class NotFoundError extends ApiError {
  constructor(message = 'Resource not found') {
    super({
      status: 404,
      code: 'NOT_FOUND',
      message,
      timestamp: new Date().toISOString(),
    });
    this.name = 'NotFoundError';
  }

  static isInstance(error: unknown): error is NotFoundError {
    return error instanceof NotFoundError;
  }
}
