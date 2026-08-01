import { ApiError } from './ApiError';

export class RateLimitError extends ApiError {
  public readonly retryAfter: number;

  constructor(retryAfter = 60, message = 'Too many requests') {
    super({
      status: 429,
      code: 'RATE_LIMIT',
      message,
      timestamp: new Date().toISOString(),
    });
    this.name = 'RateLimitError';
    this.retryAfter = retryAfter;
  }

  static isInstance(error: unknown): error is RateLimitError {
    return error instanceof RateLimitError;
  }
}
