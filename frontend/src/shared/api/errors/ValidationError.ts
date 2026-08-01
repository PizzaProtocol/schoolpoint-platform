import { ApiError } from './ApiError';
import type { FieldError } from '../types';

export class ValidationError extends ApiError {
  public readonly fieldErrors: FieldError[];

  constructor(message = 'Validation failed', fieldErrors: FieldError[] = []) {
    super({
      status: 422,
      code: 'VALIDATION_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
    this.name = 'ValidationError';
    this.fieldErrors = fieldErrors;
  }

  getFieldError(field: string): FieldError | undefined {
    return this.fieldErrors.find((fe) => fe.field === field);
  }

  hasFieldErrors(): boolean {
    return this.fieldErrors.length > 0;
  }

  static isInstance(error: unknown): error is ValidationError {
    return error instanceof ValidationError;
  }
}
