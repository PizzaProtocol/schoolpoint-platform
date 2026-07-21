/**
 * Base error for all auth-layer failures.
 */
export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

/**
 * Thrown when a GET /api/v1/identity/me response arrives after the access
 * token has already changed. This is a normal race condition, not an error.
 * Callers should silently discard the response and move on.
 */
export class IdentityDiscardedError extends AuthError {
  constructor() {
    super('identity/me response arrived after token change — discarded');
    this.name = 'IdentityDiscardedError';
  }
}
