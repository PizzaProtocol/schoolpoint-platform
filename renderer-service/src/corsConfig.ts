import type { CorsOptions } from 'cors';

/**
 * Browser origins of the local SchoolPoint frontend that are allowed to call
 * the renderer directly (the frontend fetches the renderer from the browser —
 * the backend does not proxy it).
 *
 * The allow-list is the project's own configuration, see `renderer-service/.env`
 * (`CORS_ORIGINS`). The values below are the fallback used when the variable
 * is not set.
 */
export const DEFAULT_ALLOWED_ORIGINS: readonly string[] = [
  'http://localhost:3000',
  'http://localhost:5173',
];

/**
 * Parses a comma-separated origin list.
 *
 * Entries are trimmed and empty entries are dropped, so a trailing comma or a
 * blank value cannot produce an "allowed" empty origin.
 */
export function parseAllowedOrigins(raw: string | undefined | null): string[] {
  if (raw == null) {
    return [];
  }
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

/**
 * Resolves the effective allow-list.
 *
 * `CORS_ORIGINS` is the documented variable (comma-separated list).
 * `CORS_ORIGIN` (a single origin) is accepted as a legacy fallback: an older
 * build of this service read exactly that name, so an environment that still
 * sets it must not silently lose its configuration.
 */
export function resolveAllowedOrigins(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const configured = parseAllowedOrigins(env.CORS_ORIGINS);
  if (configured.length > 0) {
    return configured;
  }
  const legacy = parseAllowedOrigins(env.CORS_ORIGIN);
  if (legacy.length > 0) {
    return legacy;
  }
  return [...DEFAULT_ALLOWED_ORIGINS];
}

/**
 * A request without an `Origin` header does not come from a browser (curl, a
 * server-side call) — the browser's CORS rules do not apply to it.
 */
export function isOriginAllowed(
  origin: string | undefined,
  allowedOrigins: readonly string[],
): boolean {
  if (!origin) {
    return true;
  }
  return allowedOrigins.includes(origin);
}

/**
 * CORS options for the renderer.
 *
 * The origin of an ALLOWED request is echoed back (`Access-Control-Allow-Origin`
 * equals the requesting origin). A fixed value or a wildcard would block every
 * origin except the one it happens to name — the request would then be refused
 * by the browser with a mismatched `Access-Control-Allow-Origin` header. A
 * foreign origin is rejected instead of being answered with a permissive
 * header.
 */
export function buildCorsOptions(allowedOrigins: readonly string[]): CorsOptions {
  return {
    origin: (origin, callback) => {
      if (isOriginAllowed(origin, allowedOrigins)) {
        callback(null, true);
        return;
      }
      callback(new Error(`CORS blocked: ${origin}`));
    },
    credentials: true,
  };
}
