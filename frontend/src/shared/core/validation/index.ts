/**
 * Generic validation utilities for DTO-to-domain validation.
 *
 * Every function throws a `ValidationError` with a descriptive message
 * on the first failure. Functions are designed to be composable —
 * callers build domain objects from the returned typed values.
 */

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

const ISO_DATE_STRICT = /^(\d{4})-(\d{2})-(\d{2})(T(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatError(field: string, expected: string, actual: unknown): string {
  const actualStr =
    actual === null
      ? 'null'
      : actual === undefined
        ? 'undefined'
        : typeof actual === 'string'
          ? `"${actual}"`
          : Array.isArray(actual)
            ? `array(${actual.length})`
            : String(actual);
  return `Validation failed: "${field}" ${expected}, got ${actualStr}`;
}

// ─── Type guards ────────────────────────────────────────────────

/**
 * Checks whether `value` is a plain (non-null, non-array) object.
 * Returns `true` for `{}` / `{ foo: 1 }` and `false` for `null`,
 * arrays, class instances, and primitives.
 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

// ─── Primitives ─────────────────────────────────────────────────

export function validateBoolean(raw: unknown, field: string): boolean {
  if (typeof raw !== 'boolean') {
    throw new ValidationError(formatError(field, 'must be a boolean', raw));
  }
  return raw;
}

export function validateFiniteNumber(raw: unknown, field: string): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    throw new ValidationError(formatError(field, 'must be a finite number', raw));
  }
  return raw;
}

export function validateString(raw: unknown, field: string): string {
  if (typeof raw !== 'string') {
    throw new ValidationError(formatError(field, 'must be a string', raw));
  }
  return raw;
}

export function validateNonEmptyString(raw: unknown, field: string): string {
  const str = validateString(raw, field);
  if (str.length === 0) {
    throw new ValidationError(formatError(field, 'must be a non-empty string', raw));
  }
  return str;
}

export function validateOptionalString(raw: unknown, field: string): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  return validateNonEmptyString(raw, field);
}

export function validateEmail(raw: unknown, field: string): string {
  const str = validateNonEmptyString(raw, field);
  if (!EMAIL_REGEX.test(str)) {
    throw new ValidationError(formatError(field, 'must be a valid email address', raw));
  }
  return str;
}

/**
 * Validates a nullable email address.
 *
 * Backend contract: `email` property MUST exist. Value can be:
 *   - `null` → allowed (returned as null)
 *   - `string` → must pass `validateEmail`
 *   - `undefined` → rejected (field is required, cannot be missing)
 *
 * This is NOT an optional field — it is REQUIRED with a nullable value.
 */
export function validateNullableEmail(raw: unknown, field: string): string | null {
  if (raw === undefined) {
    throw new ValidationError(formatError(field, 'is required (must not be undefined)', raw));
  }
  if (raw === null) return null;
  return validateEmail(raw, field);
}

/**
 * Validates that a string has no leading or trailing whitespace.
 * Rejects strings like `"  foo"` or `"bar\t"`.
 */
export function validateTrimmedString(raw: unknown, field: string): string {
  const str = validateNonEmptyString(raw, field);
  if (str !== str.trim()) {
    throw new ValidationError(
      formatError(field, 'must not contain leading or trailing whitespace', raw),
    );
  }
  return str;
}

// ─── Enums ──────────────────────────────────────────────────────

/**
 * Validates that `raw` is a member of `validValues`.
 * Iterates the set instead of using `.has()` so the returned value
 * is narrowed to `T` without an unsafe cast.
 */
export function validateEnum<T extends string>(
  raw: unknown,
  validValues: ReadonlySet<T>,
  field: string,
): T {
  if (typeof raw !== 'string') {
    throw new ValidationError(formatError(field, 'must be a valid enum value', raw));
  }
  for (const v of validValues) {
    if (v === raw) return v;
  }
  throw new ValidationError(formatError(field, 'must be a valid enum value', raw));
}

// ─── Arrays ─────────────────────────────────────────────────────

export function validateArray(raw: unknown, field: string): unknown[] {
  if (!Array.isArray(raw)) {
    throw new ValidationError(formatError(field, 'must be an array', raw));
  }
  return raw;
}

export function validateStringArray(raw: unknown, field: string): string[] {
  const arr = validateArray(raw, field);
  const result: string[] = [];
  for (let i = 0; i < arr.length; i++) {
    const elem = arr[i];
    if (typeof elem !== 'string' || elem.length === 0) {
      throw new ValidationError(
        formatError(`${field}[${i}]`, 'must be a non-empty string', elem),
      );
    }
    result.push(elem);
  }
  return result;
}

export function validateNoDuplicates(arr: readonly unknown[], field: string, elementLabel: string): void {
  if (arr.length <= 1) return;
  const seen = new Set<unknown>();
  for (let i = 0; i < arr.length; i++) {
    if (seen.has(arr[i])) {
      throw new ValidationError(
        `Validation failed: "${field}" contains duplicate ${elementLabel} "${arr[i]}" at index ${i}`,
      );
    }
    seen.add(arr[i]);
  }
}

// ─── Dates ──────────────────────────────────────────────────────

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = new Date(year, month, 0).getDate();
  return day <= daysInMonth;
}

export function validateISODateString(raw: unknown, field: string): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'string') {
    throw new ValidationError(formatError(field, 'must be an ISO 8601 date string', raw));
  }

  const match = ISO_DATE_STRICT.exec(raw);
  if (!match) {
    throw new ValidationError(formatError(field, 'must be a valid ISO 8601 date string', raw));
  }

  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);

  if (!isValidCalendarDate(year, month, day)) {
    throw new ValidationError(formatError(field, 'must be a valid calendar date', raw));
  }

  if (match[4]) {
    const hours = parseInt(match[5], 10);
    const minutes = parseInt(match[6], 10);
    const seconds = parseInt(match[7], 10);
    if (hours > 23 || minutes > 59 || seconds > 59) {
      throw new ValidationError(formatError(field, 'must have valid time components', raw));
    }
  }

  return raw;
}
