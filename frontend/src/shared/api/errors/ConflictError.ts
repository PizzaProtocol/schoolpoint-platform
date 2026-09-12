import { ApiError } from './ApiError';

export class ConflictError extends ApiError {
  public readonly existingDraftId?: number;

  constructor(message = 'Resource conflict', code = 'CONFLICT', existingDraftId?: number) {
    super({
      status: 409,
      code,
      message,
      timestamp: new Date().toISOString(),
    });
    this.name = 'ConflictError';
    this.existingDraftId = existingDraftId;
  }

  static isInstance(error: unknown): error is ConflictError {
    return error instanceof ConflictError;
  }
}
