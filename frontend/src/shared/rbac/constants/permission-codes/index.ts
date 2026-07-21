/**
 * =============================================================================
 * Permission code infrastructure constants
 * =============================================================================
 *
 * This file is NOT a permission catalog. The backend's `permissions` table
 * is the single source of truth.
 *
 * ── Why this exists at all ───────────────────────────────────────────────
 * A small set of permission codes are referenced from MULTIPLE infrastructure
 * components — router, navigation manifests, PermissionGuard, WorkspaceRouter.
 * Without constants, the same string literal would be repeated across many
 * files, and a typo in any one of them would silently grant the wrong access.
 *
 * ── Rules ────────────────────────────────────────────────────────────────
 * 1. Only include a constant if it is referenced from 2+ infrastructure files
 *    (router, navigation manifest, PermissionGuard, WorkspaceRouter).
 * 2. Domain-specific codes used in a single feature are NOT included — write
 *    the string literal at the call site instead. A new permission added on
 *    the backend never requires touching this file.
 * 3. Adding a constant here is an explicit signal: "this code is part of the
 *    navigation/routing skeleton, not a single feature flag."
 * 4. The values are intentionally equal to the keys. The whole point is
 *    grep-ability and IDE auto-completion — not a permission registry.
 * 5. No alias permissions. If backend defines SUBJECT_MANAGE, use
 *    SUBJECT_MANAGE, not SUBJECTS_CREATE.
 *
 * ── Immutability ─────────────────────────────────────────────────────────
 * PermissionCode is frozen at build time. Neither runtime code nor tests
 * may add, remove, or modify permission codes after import.
 *
 * Visual metadata for any category is NOT defined here; see
 * `shared/rbac/constants/permissionMetadata.ts`.
 */

import { DASHBOARD } from './dashboard';
import { USERS } from './users';
import { SYSTEM } from './system';
import { REFERENCE } from './reference';
import { CONTENT } from './content';
import { ANALYTICS } from './analytics';
import { MEDIA } from './media';

export const PermissionCode = Object.freeze({
  ...DASHBOARD,
  ...USERS,
  ...SYSTEM,
  ...REFERENCE,
  ...CONTENT,
  ...ANALYTICS,
  ...MEDIA,
});

export type PermissionCodeValue =
  (typeof PermissionCode)[keyof typeof PermissionCode];

/**
 * A `KnownPermissionCode` is one of the known, infrastructure-level constant
 * values defined above. Use this in route guards, navigation manifests,
 * and other infrastructure code where only known codes are accepted.
 */
export type KnownPermissionCode = PermissionCodeValue;

/**
 * A `PermissionCode` is any string the backend may return. The literal union
 * above is the set of *known* codes; `string & {}` allows the backend to
 * introduce new ones without forcing a frontend release.
 *
 * Use this type in:
 *   - Backend DTO parsers (AuthMapper)
 *   - Permission value arrays (User.permissions)
 *   - Any context where forward compatibility matters
 */
export type PermissionCode = KnownPermissionCode | (string & {});
