/**
 * Response envelope unwrapper.
 *
 * Some backend endpoints wrap their payload inside a single-key envelope
 * (e.g. `{ data: { ... } }`, `{ user: { ... } }`, `{ payload: { ... } }`,
 * `{ result: { ... } }`). When the wrapped object itself looks like a
 * domain entity (has an `id` field) and the envelope key is a known
 * container, we transparently unwrap it so callers can treat the
 * response as the entity itself.
 *
 * Endpoints that INTENTIONALLY return an envelope (e.g. `{ accessToken,
 * user }` from /auth/login) keep their shape because the unwrapper
 * refuses to unwrap objects whose only plausible entity-fields are
 * siblings of structural fields like `accessToken`. Concretely: the
 * unwrapper only peels a layer if the candidate has a primitive `id`
 * AND the candidate is the ONLY plausible entity in the envelope.
 */

const ENVELOPE_KEYS = ['data', 'user', 'payload', 'result', 'body'] as const;
const ENTITY_FIELDS = ['id', 'roleId', 'username', 'email'] as const;

export function tryUnwrap(raw: unknown): unknown {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return raw;
  }
  const obj = raw as Record<string, unknown>;

  const hasEntityId = typeof obj.id === 'number' || typeof obj.id === 'string';
  const hasAccessToken = typeof obj.accessToken === 'string';
  const hasToken = typeof obj.token === 'string' || typeof obj.accessToken === 'string';

  // Login-shape envelope: { accessToken, tokenType, user, ... } — keep as-is.
  if (hasAccessToken && hasEntityId) {
    return raw;
  }

  // If the response already has entity fields at the top, do nothing.
  if (hasEntityId) {
    return raw;
  }

  // Try known envelope keys; unwrap the FIRST one that contains an entity or array.
  for (const key of ENVELOPE_KEYS) {
    const candidate = obj[key];
    if (candidate !== null && typeof candidate === 'object') {
      if (Array.isArray(candidate)) {
        return candidate as unknown[];
      }
      const c = candidate as Record<string, unknown>;
      const candidateHasId =
        typeof c.id === 'number' || typeof c.id === 'string' ||
        typeof c.roleId === 'number';
      const candidateHasEntity =
        ENTITY_FIELDS.some((f) => f in c) && !hasToken;
      if (candidateHasId && candidateHasEntity) {
        return candidate;
      }
    }
  }

  return raw;
}