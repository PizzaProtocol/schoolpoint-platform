# ADR-004 Frontend Permission Catalog Architecture

**Status:** Accepted  
**Date:** 2026-06-13  
**Driver:** PBAC alignment — backend emits `PermissionCode`, frontend must mirror without drift  

---

## Context

SchoolPoint backend uses `PermissionCode`, `RoleCode`, and `RolePermission` for authorization.  
The frontend previously maintained a flat `Permissions` constant object that:

- Drifted from backend codes
- Lacked metadata (label, group, description) needed by Role Management UI
- Had no O(1) lookup structure
- Required manual enumeration for the full permission list (`ALL_PERMISSIONS`)

---

## Decision

### 1. `PermissionCatalog` — frontend source of truth

All permission definitions live in a single structured object:

```ts
PermissionCatalog.User.VIEW.code       // → 'USER_VIEW'
PermissionCatalog.User.VIEW.label      // → 'View Users'
PermissionCatalog.User.VIEW.group      // → 'USERS'  (domain key)
PermissionCatalog.User.VIEW.description // → 'View user list...'
```

- Codes must match backend `PermissionCode` values exactly
- Adding a new group is as simple as adding a key to `PermissionCatalog`
- No manual `ALL_PERMISSIONS` maintenance — it is auto-derived

### 2. Domain Group vs Display Label

`PermissionGroup` enum uses **domain keys** (`'USERS'`, `'ROLES'`, …), not display text.  
Display labels live in a separate `PermissionGroupLabels` record.

This decouples the domain model from presentation and makes future i18n trivial.

### 3. `PermissionMap` — O(1) lookup

A `Map<string, PermissionEntry>` is built once at module initialization.  
Utilities (`getPermission`, `getPermissionLabel`, etc.) delegate to this map.

No linear scans in render paths.

### 4. Utility layer

All permission metadata access goes through:

```ts
getPermission(code)        // → PermissionEntry | undefined
getPermissionLabel(code)   // → string
getPermissionGroup(code)   // → PermissionGroup | undefined
isValidPermission(code)    // → boolean
```

These are the single frontend access layer — no direct `PermissionMap.get()` calls in components.

### 5. Deprecated `Permissions` bridge

The legacy `Permissions` object is still exported with a `@deprecated` JSDoc tag to ease migration.  
All new code must use `PermissionCatalog.X.Y.code`.

The bridge will be removed in a future release.

---

## Consequences

### Positive

- Single source of truth — no duplicate lists
- Auto-derived `ALL_PERMISSIONS` — no drift  
- O(1) lookup — safe for render paths  
- Group domain model is decoupled from display — i18n ready  
- Full metadata available for Role Editor, Permission Matrix, etc.  
- Adding a new permission = one catalog entry, nothing else  
- `PermissionCode` type is a strict union — invalid codes fail at compile time  

### Negative

- Slightly more verbose: `PermissionCatalog.User.VIEW.code` instead of `Permissions.User.VIEW`  
- Bridge (`Permissions`) must remain until all consumers are migrated  
- Catalog must be manually kept in sync with backend `PermissionCode` enum  
  (Future codegen from OpenAPI can automate this; the catalog shape supports it)

---

## Future OpenAPI Synchronization Plan

When backend exposes `PermissionCode` via OpenAPI:

1. Generate TypeScript type from OpenAPI spec (e.g. `openapi-typescript`)
2. Validate that every `PermissionCatalog` entry's `code` matches the generated union
3. Optionally, auto-generate a `PermissionCatalog` variant from the API response

The current architecture already supports this:

```ts
// Future generated type
export type GeneratedPermissionCode = 'USER_VIEW' | 'USER_CREATE' | ...;

// Validation helper
import type { PermissionCode } from './permissions';
type _Check: PermissionCode extends GeneratedPermissionCode ? true : never;
```

No architectural refactoring is needed — only the code strings inside `PermissionCatalog` need to match.

---

## References

- `src/auth/permissions/permissions.ts` — catalog, map, types
- `src/auth/permissions/permission-utils.ts` — utilities
- `src/auth/permissions/permissions.test.ts` — integrity tests
