import { ApiError } from './ApiError';

export class ServerError extends ApiError {
  constructor(message = 'Internal server error', status = 500) {
    super({
      status,
      code: 'SERVER_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
    this.name = 'ServerError';
  }

  static isInstance(error: unknown): error is ServerError {
    return error instanceof ServerError;
  }
}
