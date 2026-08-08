/**
 * PermissionCatalog — the single sanctioned way to enumerate permission codes
 * at runtime.
 *
 * Application code must NOT call `Object.keys`, `Object.values` or
 * `Object.entries` on `PermissionCode` directly:
 *
 *   - such calls break under tree-shaking (individual constants become the
 *     only retained bindings);
 *   - they couple every caller to the internal shape of the generated object.
 *
 * All enumeration is centralized here and derived from the generated
 * `PermissionCode` map. The values never come from a hand-maintained list —
 * the backend PermissionCode.java remains the single source of truth.
 */
import { PermissionCode } from './permission-codes';
import type { PermissionCodeValue } from './permission-codes';

export interface PermissionCatalogEntry {
  /** Constant name, e.g. `USER_VIEW`. */
  readonly name: string;
  /** The permission code string, e.g. `'USER_VIEW'`. */
  readonly value: PermissionCodeValue;
}

/**
 * Runtime helpers backed by the generated catalog. `codes()` / `values()` /
 * `entries()` return new arrays on each call, so mutating the result never
 * affects the frozen source catalog.
 */
export const PermissionCatalog = Object.freeze({
  /** All permission constant names, in catalog (source) order. */
  codes(): readonly string[] {
    return Object.keys(PermissionCode);
  },
  /** All permission code strings, in catalog (source) order. */
  values(): readonly PermissionCodeValue[] {
    return Object.values(PermissionCode) as PermissionCodeValue[];
  },
  /** `{ name, value }` pairs for every permission, in catalog order. */
  entries(): readonly PermissionCatalogEntry[] {
    return Object.entries(PermissionCode).map(([name, value]) => ({
      name,
      value: value as PermissionCodeValue,
    }));
  },
  /** Total number of permission codes in the catalog. */
  count(): number {
    return Object.keys(PermissionCode).length;
  },
  /** Runtime membership test — does this string exist in the catalog? */
  has(code: string): code is PermissionCodeValue {
    return code in PermissionCode;
  },
});