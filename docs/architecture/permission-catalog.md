# Permission Catalog Architecture

> **Status:** ACTIVE
> **Scope:** frontend ← backend permission flow
> **Principle:** Single Source of Truth

## 1. Why generation exists

Every permission code in the system is defined exactly once — in the backend:

```
backend/docs/architecture/permission-catalog.yaml          ← catalog definition (SSOT)
        │  (hand-maintained; validated by backend/scripts/validate-permission-catalog.py)
        ▼
backend/src/main/java/.../authorization/security/model/PermissionCode.java
        │  (hand-maintained constants; parse target for the frontend generator)
        ▼
frontend/scripts/extract-permissions.mjs  ──►  generates:
   ├── frontend/src/shared/rbac/constants/permission-catalog.ts
   └── frontend/src/shared/rbac/constants/permission-codes/index.ts
        │
        ▼
frontend/src/shared/rbac/index.ts  (public facade)
```

The frontend must never contain a permission that the backend does not know.
If a permission is added on the backend, the frontend catalog must be
regenerated — never patched by hand. Generation exists to make that rule
mechanical instead of procedural.

## 2. Why the frontend never creates its own permissions

- The backend enforces authorization on every API request. A frontend-only
  permission would be dead code that gives the UI false affordances.
- Hand-added frontend permissions drift from `PermissionCode.java`, and drift
  produces silent bugs: guards that never trigger, menu items nobody can see,
  and checks that reference codes the backend rejects.
- Generated files make the compiler and CI the enforcement mechanism instead
  of developer discipline.

**Rule:** `PermissionCode.java` is the single source of truth. The frontend
derives everything from it. The frontend creates nothing.

## 3. Adding a new permission

1. Add the constant to `PermissionCode.java` (backend), following the naming
   conventions in `backend/docs/architecture/rbac-v2.md`.
2. Run `node scripts/extract-permissions.mjs` (from `frontend/`).
3. If the permission needs a UI label, add `displayName`/`description`
   entries to `frontend/src/shared/i18n/translations/{en,ru}/permissions.ts`
   (both languages, same keys).
4. Commit the regenerated files together with the backend change.
5. CI runs the four gates (see §7); if any fails, the merge is blocked.

You never edit `permission-catalog.ts` or `permission-codes/index.ts`
directly — the generator owns them.

## 4. How extract-permissions.mjs works

Input: `backend/src/main/java/ru/ildar/schoolpoint/authorization/security/model/PermissionCode.java`.

Pipeline:

1. Strip comments/annotations and parse every
   `public static final String NAME = "VALUE"` constant.
2. Validate the backend structure (class name, non-empty, no duplicate
   constant names, no duplicate values).
3. Compute a SHA-256 hash of the backend file.
4. Generate both files with an `AUTO-GENERATED` header that embeds the hash:

   ```
   ////////////////////////////////////////////////////////////
   //
   // AUTO-GENERATED
   //
   // DO NOT EDIT MANUALLY
   //
   // Generated from:
   //
   //   backend/src/main/java/.../PermissionCode.java
   //
   // Source Hash: <sha256>
   //
   ////////////////////////////////////////////////////////////
   ```

5. Write the catalog:

   - one `export const CODE = 'CODE'` per permission, sorted by ASCII code
     point (locale-independent — deterministic on every machine);
   - `export const PermissionCode = Object.freeze({ ... })` — the runtime map;
   - `export type PermissionCodeValue = (typeof PermissionCode)[keyof typeof PermissionCode]`
     — the strict union, always derived from the runtime object, never
     hand-written;
   - `ALL_PERMISSION_CODES` — the runtime list of every value.

6. Write the barrel (`permission-codes/index.ts`) re-exporting the object,
   the types, and each individual constant for tree-shaking.

The output is fully deterministic and idempotent: re-running the generator
with an unchanged backend produces byte-identical files.

`node scripts/extract-permissions.mjs --check` regenerates everything in
memory and fails (exit 1) if either generated file differs from the committed
one or its embedded hash does not match the backend. This detects:

- a backend permission added/removed/renamed without regenerating;
- manual edits to a generated file;
- manual reordering of a generated file.

## 5. How validate-permissions.mjs works

`node scripts/validate-permissions.mjs` runs 14 checks. Any failure → exit 1:

| # | Check | Purpose |
|---|-------|---------|
| 1 | Backend ↔ catalog set equality | catalog is exactly the backend |
| 2–3 | i18n EN / RU ↔ catalog | translations cover every code, no extras |
| 4 | EN ↔ RU parity | both locales carry identical keys |
| 5 | String literals in `hasPermission(...)` | no hard-coded codes in checks |
| 6 | Empty translations | no blank labels |
| 7 | Public API surface | no imports of the generated catalog outside the barrel; no `permission-codes/<subpath>` imports |
| 8 | Stale imports | no imports of deleted `permission-codes/*` files |
| 9 | No direct enumeration | `Object.keys/values/entries(PermissionCode)` only inside the sanctioned helper |
| 10 | Protection headers | generated files carry `AUTO-GENERATED` + a valid Source Hash |
| 11 | Ordering | catalog is sorted; manual reorder fails |
| 12 | Duplicates | `Object.values(PermissionCode)` would contain no repeats |
| 13 | Type derivation | `PermissionCodeValue` is derived from `typeof PermissionCode` |
| 14 | Broader literal scan (informational) | catches look-alike literals |

## 6. Public API and the PermissionCatalog helper

Application code imports permission codes **only** from:

- `@/shared/rbac` (public facade), or
- `shared/rbac/constants/permission-codes` (the index barrel).

Forbidden: direct imports of `permission-catalog.ts` (only the barrel may),
relative walks like `../permission-catalog`, and `permission-codes/<subpath>`
imports. Check 7 enforces this in CI.

Direct enumeration is centralized in
`src/shared/rbac/constants/permissionCatalog.ts`:

- `PermissionCatalog.codes()` — constant names;
- `PermissionCatalog.values()` — permission code strings;
- `PermissionCatalog.entries()` — `{ name, value }` pairs;
- `PermissionCatalog.count()` — total number;
- `PermissionCatalog.has(code)` — runtime membership.

Feature code must use these helpers instead of `Object.keys/values/entries`
on `PermissionCode` (Check 9). This keeps enumeration tree-shaking-safe and
decoupled from the shape of the generated object.

## 7. What CI checks

`.github/workflows/permission-catalog.yml` runs in the `frontend` directory:

1. `node scripts/extract-permissions.mjs --check` — catalog in sync with backend;
2. `node scripts/validate-permissions.mjs` — all 14 checks;
3. `npx tsc --noEmit -p tsconfig.app.json` — type safety (a stale type or a
   wrong string literal is a compile error);
4. `npx vitest run` — unit tests.

A merge is impossible while any of the four steps fails.

## 8. Generated files — never edit manually

| Path | Status |
|------|--------|
| `frontend/src/shared/rbac/constants/permission-catalog.ts` | GENERATED — do not edit |
| `frontend/src/shared/rbac/constants/permission-codes/index.ts` | GENERATED — do not edit |

Hand-maintained files (safe to edit, but they derive from generated data):

- `frontend/src/shared/rbac/constants/permissionCatalog.ts` — runtime helper;
- `frontend/src/shared/rbac/index.ts` — public facade;
- `frontend/src/shared/i18n/translations/{en,ru}/permissions.ts` — labels;
- `frontend/scripts/extract-permissions.mjs` — generator;
- `frontend/scripts/validate-permissions.mjs` — validator.

Anything outside these paths that adds or references a permission code is an
architecture violation.

## 9. How to detect/fix drift

```bash
cd frontend
node scripts/extract-permissions.mjs --check   # fails → drift or manual edit
node scripts/extract-permissions.mjs           # regenerate
node scripts/validate-permissions.mjs          # full validation
```

If `--check` reports a hash mismatch on an unmodified file, the backend
changed without regeneration — regenerate and commit. If it reports a hash
mismatch on a file that was edited by hand, restore from `git checkout` and
regenerate.
