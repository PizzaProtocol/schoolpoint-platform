import { ApiError } from './ApiError';

export class ConflictError extends ApiError {
  constructor(message = 'Resource conflict') {
    super({
      status: 409,
      code: 'CONFLICT',
      message,
      timestamp: new Date().toISOString(),
    });
    this.name = 'ConflictError';
  }

  static isInstance(error: unknown): error is ConflictError {
    return error instanceof ConflictError;
  }
}
