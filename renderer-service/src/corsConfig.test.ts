import { describe, it, expect } from 'vitest';
import {
  DEFAULT_ALLOWED_ORIGINS,
  parseAllowedOrigins,
  resolveAllowedOrigins,
  isOriginAllowed,
  buildCorsOptions,
} from './corsConfig.js';

describe('parseAllowedOrigins', () => {
  it('splits a comma-separated list and trims the entries', () => {
    expect(parseAllowedOrigins('http://localhost:3000, http://localhost:5173')).toEqual([
      'http://localhost:3000',
      'http://localhost:5173',
    ]);
  });

  it('drops empty entries (a trailing comma must not allow an empty origin)', () => {
    expect(parseAllowedOrigins('http://localhost:3000,')).toEqual(['http://localhost:3000']);
    expect(parseAllowedOrigins(' , , ')).toEqual([]);
  });

  it('returns an empty list for an unset variable', () => {
    expect(parseAllowedOrigins(undefined)).toEqual([]);
    expect(parseAllowedOrigins(null)).toEqual([]);
  });
});

describe('resolveAllowedOrigins', () => {
  it('uses CORS_ORIGINS (the documented variable)', () => {
    const origins = resolveAllowedOrigins({
      CORS_ORIGINS: 'http://localhost:3000,http://localhost:5173',
    });
    expect(origins).toEqual(['http://localhost:3000', 'http://localhost:5173']);
  });

  it('falls back to the legacy single-origin variable', () => {
    const origins = resolveAllowedOrigins({ CORS_ORIGIN: 'http://localhost:3000' });
    expect(origins).toEqual(['http://localhost:3000']);
  });

  it('prefers CORS_ORIGINS over the legacy variable', () => {
    const origins = resolveAllowedOrigins({
      CORS_ORIGINS: 'http://localhost:5173',
      CORS_ORIGIN: 'http://localhost:3000',
    });
    expect(origins).toEqual(['http://localhost:5173']);
  });

  it('falls back to the project defaults when nothing is configured', () => {
    expect(resolveAllowedOrigins({})).toEqual([...DEFAULT_ALLOWED_ORIGINS]);
    expect(DEFAULT_ALLOWED_ORIGINS).toContain('http://localhost:3000');
    expect(DEFAULT_ALLOWED_ORIGINS).toContain('http://localhost:5173');
  });
});

describe('isOriginAllowed', () => {
  const allowed = ['http://localhost:3000', 'http://localhost:5173'];

  it('allows a configured origin', () => {
    expect(isOriginAllowed('http://localhost:5173', allowed)).toBe(true);
    expect(isOriginAllowed('http://localhost:3000', allowed)).toBe(true);
  });

  it('rejects a foreign origin', () => {
    expect(isOriginAllowed('http://evil.example', allowed)).toBe(false);
    expect(isOriginAllowed('http://localhost:5174', allowed)).toBe(false);
    expect(isOriginAllowed('http://localhost:3000.evil.example', allowed)).toBe(false);
  });

  it('allows a request without an Origin header (not a browser request)', () => {
    expect(isOriginAllowed(undefined, allowed)).toBe(true);
  });
});

describe('buildCorsOptions', () => {
  const allowed = ['http://localhost:3000', 'http://localhost:5173'];

  /** The cors package calls the origin callback with (origin, callback). */
  function callOriginCallback(origin: string | undefined): { error: Error | null; allow: unknown } {
    const options = buildCorsOptions(allowed);
    const originFn = options.origin as (
      origin: string | undefined,
      callback: (err: Error | null, allow?: unknown) => void,
    ) => void;
    let error: Error | null = null;
    let allow: unknown;
    originFn(origin, (err, value) => {
      error = err;
      allow = value;
    });
    return { error, allow };
  }

  it('echoes the origin of an allowed request (never a fixed value)', () => {
    expect(callOriginCallback('http://localhost:5173')).toEqual({ error: null, allow: true });
    expect(callOriginCallback('http://localhost:3000')).toEqual({ error: null, allow: true });
  });

  it('rejects a foreign origin instead of answering with a permissive header', () => {
    const { error, allow } = callOriginCallback('http://evil.example');
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain('CORS blocked');
    expect(allow).toBeUndefined();
  });
});
