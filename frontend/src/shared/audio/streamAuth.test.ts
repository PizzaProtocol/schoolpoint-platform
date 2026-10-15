import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/errors/ApiError';
import { ForbiddenError } from '../api/errors/ForbiddenError';
import { NotFoundError } from '../api/errors/NotFoundError';
import { UnauthorizedError } from '../api/errors/UnauthorizedError';
import { assetStreamPath, buildStreamHeaders, resolveStreamUrl, toStreamHttpError } from './streamAuth';

vi.mock('../api/session-error-handler', () => ({
  shouldLogoutOn401: vi.fn(() => true),
  handleSessionLogout: vi.fn(),
}));

vi.mock('../api/forbidden-error-handler', () => ({
  forbiddenErrorBus: { emit: vi.fn() },
}));

const TOKEN_KEY = 'sp.auth.access-token.v1';

describe('streamAuth', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('resolves the stream path against the asset UUID (never a numeric id)', () => {
    expect(assetStreamPath('9f3a2c1e-0000-4000-8000-000000000001')).toBe(
      '/api/v1/assets/9f3a2c1e-0000-4000-8000-000000000001/stream',
    );
  });

  it('resolveStreamUrl matches the ApiClient baseURL convention', () => {
    // VITE_API_BASE_URL is unset in tests, so the URL stays root-relative.
    expect(resolveStreamUrl('probe-uuid')).toBe('/api/v1/assets/probe-uuid/stream');
    expect(resolveStreamUrl('probe-uuid')).not.toContain('undefined');
    expect(resolveStreamUrl('probe-uuid')).not.toContain('null');
  });

  it('buildStreamHeaders carries the Bearer token and asks for raw bytes', () => {
    localStorage.setItem(TOKEN_KEY, 'test-token');
    const headers = buildStreamHeaders();
    expect(headers['Authorization']).toBe('Bearer test-token');
    expect(headers['Accept']).toContain('audio/');
    // No Range header: the backend answers 200 and streams incrementally.
    expect(headers['Range']).toBeUndefined();
  });

  it('buildStreamHeaders throws UnauthorizedError without a token (never an opaque 401)', () => {
    expect(() => buildStreamHeaders()).toThrow(UnauthorizedError);
  });

  it('toStreamHttpError maps 401 to UnauthorizedError', () => {
    const error = toStreamHttpError('/api/v1/assets/x/stream', 401, 'Unauthorized');
    expect(error).toBeInstanceOf(UnauthorizedError);
    expect(error.status).toBe(401);
  });

  it('toStreamHttpError maps 403 to ForbiddenError', () => {
    const error = toStreamHttpError('/api/v1/assets/x/stream', 403, 'Forbidden');
    expect(error).toBeInstanceOf(ForbiddenError);
    expect(error.status).toBe(403);
  });

  it('toStreamHttpError maps 404 to NotFoundError', () => {
    const error = toStreamHttpError('/api/v1/assets/x/stream', 404, 'Not Found');
    expect(error).toBeInstanceOf(NotFoundError);
    expect(error.status).toBe(404);
  });

  it('toStreamHttpError keeps exotic statuses typed (400 -> ApiError, never silent)', () => {
    const error = toStreamHttpError('/api/v1/assets/x/stream', 400, 'Bad Request');
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
  });
});
