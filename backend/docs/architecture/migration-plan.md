# Migration Plan — Permission Catalog v1

> **Catalog versions:**
> - `permission-catalog.yaml` — `catalogVersion: 1` (current, target)
> - This file documents the migration from the legacy state to Catalog v1.

---

## Migration M1 — Schema update

**Catalog version:** 0 → 1
**Forward:**

```sql
-- Add status column to permissions table
ALTER TABLE permissions ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE';

-- Add catalog_version tracking (optional, for documentation)
COMMENT ON TABLE permissions IS 'Permission Catalog v1';
```

**Rollback:**

```sql
ALTER TABLE permissions DROP COLUMN status;
```

---

## Migration M2 — PermissionCategory enum

**Catalog version:** 0 → 1
**Forward:**

```sql
-- Add new categories to PermissionCategory enum
-- Java enum must be updated BEFORE this migration runs
-- New values: ORGANIZATION, ASSESSMENT, GAMIFICATION, WORKSPACE
```

**Java change:**
- `PermissionCategory.java`: add `ORGANIZATION`, `ASSESSMENT`, `GAMIFICATION`, `WORKSPACE`

**Rollback:**
- Remove values from enum (Revert `PermissionCategory.java`)
- No SQL rollback needed

---

## Migration M3 — CREATE new permissions

**Catalog version:** 0 → 1
**Forward:**

Insert all permissions with `status = 'ACTIVE'` from `permission-catalog.yaml` that do not already exist in the database.

Groups:
- DASHBOARD (KEEP existing)
- USERS: `USER_VIEW`, `USER_EDIT`, `USER_DELETE`, `USER_ACTIVATE`, `USER_DEACTIVATE`, `USER_RESET_PASSWORD`, `USER_FORCE_LOGOUT`, `USER_VERIFY_EMAIL` (CREATE)
- ROLES: `ROLE_PERMISSION_ASSIGN` (CREATE)
- AUDIT: `AUDIT_VIEW` (RENAME from `AUDIT_READ`), `AUDIT_EXPORT` (CREATE if not exists)
- SETTINGS: `SETTINGS_VIEW` (CREATE)
- ORGANIZATION: all 8 (CREATE)
- INVITATION: all 3 (CREATE)
- PROFILES: all 6 (KEEP from V91 with proper category)
- ONBOARDING: `ONBOARDING_VIEW`, `ONBOARDING_ANSWER` (CREATE)
- CONTENT: TOPIC, CHAPTER, LESSON, ACTIVITY (all CREATE)
- PROGRAM: ACTIVATE/DEACTIVATE (CREATE)
- CURRICULUM_GRADE_SUBJECT: all 6 (CREATE)
- TOPIC_PROPOSAL: all 3 (CREATE)
- DELEGATION_RULE: all 4 (CREATE)
- GRADE_LEVEL_MANAGE, GRADE_SCALE_MANAGE, GRADE_VALUE_MANAGE, GRADE_RULE_MANAGE (CREATE)
- GRADE_VIEW, GRADE_CREATE, GRADE_EDIT, GRADE_APPROVE, GRADE_REJECT (CREATE)
- ACHIEVEMENT_MANAGE, REWARD_MANAGE, TITLE_MANAGE, GAMIFICATION_RULE_MANAGE (CREATE)
- CLASS_TEMPLATE_MANAGE, CLASS_LETTER_MANAGE (CREATE)

**Rollback:**

```sql
DELETE FROM permissions WHERE code IN (
  'USER_VIEW', 'USER_EDIT', 'USER_DELETE', 'USER_ACTIVATE', 'USER_DEACTIVATE',
  'USER_RESET_PASSWORD', 'USER_FORCE_LOGOUT', 'USER_VERIFY_EMAIL',
  'ROLE_PERMISSION_ASSIGN', 'AUDIT_VIEW', 'AUDIT_EXPORT',
  'SETTINGS_VIEW',
  -- ... (full list from migration)
);
```

---

## Migration M4 — Deprecate legacy permissions

**Catalog version:** 0 → 1
**Forward:**

```sql
UPDATE permissions SET status = 'DEPRECATED' WHERE code IN (
  -- Legacy V91 (replaced by new codes)
  'GRADE_VIEW_SELF', 'GRADE_VIEW_CHILD', 'GRADE_VIEW_CLASS', 'GRADE_VIEW_ALL',
  'GRADE_CREATE', 'GRADE_EDIT', 'GRADE_DELETE',
  'ORGANIZATION_VIEW', 'ORGANIZATION_MANAGE',
  'GAMIFICATION_VIEW', 'GAMIFICATION_MANAGE',
  'ONBOARDING_VIEW', 'ONBOARDING_MANAGE',
  'ACHIEVEMENT_VIEW', 'ACHIEVEMENT_MANAGE',
  'SUBJECT_VIEW', 'SUBJECT_CREATE', 'SUBJECT_EDIT', 'SUBJECT_DELETE',
  'REPORT_VIEW', 'REPORT_GENERATE',

  -- Generic CONTENT (replaced by resource-specific)
  'CONTENT_CREATE', 'CONTENT_EDIT', 'CONTENT_REVIEW', 'CONTENT_APPROVE',
  'CONTENT_PUBLISH', 'CONTENT_ARCHIVE', 'CONTENT_UPDATE',

  -- Anti-pattern: role-as-permission
  'CONTENT_AUTHOR', 'CONTENT_REVIEWER', 'CONTENT_PUBLISHER', 'CURRICULUM_MANAGER',

  -- V113/V117 unused
  'USER_READ', 'USER_UPDATE', 'USER_DELETE_OLD', 'USER_ACTIVATE_OLD', 'USER_DEACTIVATE_OLD',
  'ROLE_PERMISSION_MANAGE', 'USER_PERMISSION_GRANT', 'USER_PERMISSION_REVOKE',
  'PERMISSION_GRANTOR_MANAGE', 'ROLE_MANAGEMENT_RULE_MANAGE', 'PERMISSION_READ',
  'SETTINGS_READ', 'SETTINGS_UPDATE',
  'SUPPORT_REQUEST_READ', 'SUPPORT_REQUEST_CREATE', 'SUPPORT_REQUEST_UPDATE',
  'SUPPORT_REQUEST_CLOSE',

  -- Duplicates
  'CURRICULUM_UPDATE', 'CURRICULUM_DELETE',
  'PERMISSION_ASSIGN'
);
```

**Important:** No permissions are deleted. The `DEPRECATED` status ensures:
- `EffectivePermissionService` still resolves them (for backward compat)
- No new role gets them assigned
- CI validates they are not used in code

**Rollback:**

```sql
UPDATE permissions SET status = 'ACTIVE' WHERE status = 'DEPRECATED';
```

---

## Migration M5 — Update role_permissions (SYSTEM_ADMIN)

**Catalog version:** 0 → 1
**Forward:**

Replace all SYSTEM_ADMIN `role_permissions` with every permission where `status = 'ACTIVE'`.

```sql
-- Remove old assignments
DELETE FROM role_permissions
WHERE role_id = (SELECT id FROM roles WHERE code = 'SYSTEM_ADMIN');

-- Assign all ACTIVE permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'SYSTEM_ADMIN'
  AND p.status = 'ACTIVE';
```

**Rollback:**

Restore from backup or re-run previous role_permissions seed.

---

## Migration M6 — Update role_permissions (other roles)

**Catalog version:** 0 → 1
**Forward:**

Replace `role_permissions` for each role according to Role Matrix principles.

- ADMINISTRATOR: USERS + SECURITY + AUDIT + SETTINGS + DASHBOARD + ORGANIZATION + ACCESS_RECOVERY
- CONTENT_MANAGER: All CONTENT + CURRICULUM + QUIZ + QUESTION + PROGRAM
- TEACHER: GRADE + QUIZ_ATTEMPT + QUESTION_VIEW + LESSON_VIEW + TOPIC_VIEW + COURSE_VIEW
- STUDENT: QUIZ_ATTEMPT + GRADE_VIEW + ONBOARDING_ANSWER + LESSON_VIEW + TOPIC_VIEW
- PARENT: GRADE_VIEW + STUDENT_PROFILE_VIEW

**Rollback:**

Restore from backup.

---

## Migration M7 — Fix category metadata

**Catalog version:** 0 → 1
**Forward:**

```sql
-- Fix V91 legacy permissions category (SUPPORT → correct)
UPDATE permissions SET category = 'USERS' WHERE code IN (
  'USER_VIEW', 'USER_CREATE', 'USER_EDIT', 'USER_DELETE', 'USER_MANAGE_ROLES'
);
UPDATE permissions SET category = 'SETTINGS' WHERE code = 'SETTINGS_MANAGE';
-- ... (full list)

-- Fix V175 workspace permissions category
UPDATE permissions SET category = 'WORKSPACE' WHERE code IN (
  'SYSTEM_WORKSPACE', 'ADMIN_WORKSPACE', 'CONTENT_WORKSPACE',
  'TEACHER_WORKSPACE', 'STUDENT_WORKSPACE', 'PARENT_WORKSPACE'
);
```

**Rollback:**

```sql
UPDATE permissions SET category = 'SUPPORT' WHERE code IN (
  'USER_VIEW', 'USER_CREATE', 'USER_EDIT', 'USER_DELETE', 'USER_MANAGE_ROLES'
);
UPDATE permissions SET category = 'SYSTEM' WHERE code IN (
  'SYSTEM_WORKSPACE', 'ADMIN_WORKSPACE', 'CONTENT_WORKSPACE',
  'TEACHER_WORKSPACE', 'STUDENT_WORKSPACE', 'PARENT_WORKSPACE'
);
```

---

## Migration M8 — Remove duplicate entries

**Catalog version:** 0 → 1
**Forward:**

Remove permissions that were created by `ON CONFLICT DO NOTHING` as duplicates.
This is safe because the first-inserted entry (kept) has all needed data;
the later entries have the same code but potentially different category/metadata.

```sql
-- Example: Remove V143 entries for codes that V91 already inserted
-- These have different category (CONTENT vs SUPPORT) but V91 won the conflict
-- We only keep the V91 versions until they get proper category in M7
-- This migration is ONLY needed if duplicate rows somehow exist
-- (Flyway's ON CONFLICT DO NOTHING should prevent this)
```

**Rollback:** N/A (no duplicate rows should exist with `ON CONFLICT DO NOTHING`).

---

## Migration M9 — Physical deletion of REMOVED permissions

**Catalog version:** 1 → 2 (future)
**Forward:**

```sql
-- Pre-check: verify no references
SELECT 'role_permissions' AS ref_table, COUNT(*) AS cnt
FROM role_permissions rp
JOIN permissions p ON rp.permission_id = p.id
WHERE p.status = 'DEPRECATED'
UNION ALL
SELECT 'user_permission_assignments', COUNT(*)
FROM user_permission_assignments upa
JOIN permissions p ON upa.permission_id = p.id
WHERE p.status = 'DEPRECATED'
UNION ALL
SELECT 'permission_grants', COUNT(*)
FROM permission_grants pg
JOIN permissions p ON pg.permission_id = p.id
WHERE p.status = 'DEPRECATED';

-- If all counts are 0:
DELETE FROM permissions WHERE status = 'DEPRECATED';
```

**Rollback:** Restore from backup.

---

## Migration Sequence (ordered)

```
M1  →  Schema: add `status` column
M2  →  Java: update PermissionCategory enum  (deploy Java FIRST)
M3  →  Data: CREATE new permissions
M4  →  Data: DEPRECATE legacy permissions
M5  →  Data: SYSTEM_ADMIN role_permissions
M6  →  Data: Other roles role_permissions
M7  →  Data: Fix category metadata
M8  →  Data: Remove duplicates
-----------------------------
Future (catalog v2):
M9  →  Data: Physical deletion of REMOVED permissions
```

---

## Backend Changes (code, not migrations)

After all migrations are applied, update:

| File | Change |
|---|---|
| `EffectivePermissionService.java` | Filter by `status = 'ACTIVE'` (already done, no change needed) |
| `WorkspaceResolver.java` | Already derives from permissions — no change |
| `PermissionAuthorityProvider.java` | Filter by `status = 'ACTIVE'` |
| ~38 controller files | Replace `@PreAuthorize` codes |
| `GradeAuthorizationPolicy.java` | Use new GRADE_* codes |
| `DelegationPolicy.java` | Update PROTECTED_PERMISSIONS |
| `OnboardingService.java` | `ONBOARDING_ACCESS` → `ONBOARDING_VIEW`/`ONBOARDING_ANSWER` |
| `InvitationController.java` | `INVITATION_MANAGE` → `INVITATION_VIEW`/`INVITATION_CREATE`/`INVITATION_REVOKE` |
| `EmailVerificationController.java` | `EMAIL_VERIFICATION_MANAGE` → `USER_VERIFY_EMAIL` |

---

## Frontend Changes

After migrations + backend are deployed:

| File | Change |
|---|---|
| `permissions.ts` | Sync PermissionCatalog with `permission-catalog.yaml` |
| `permission-groups.ts` | Sync groups |
| `domains/*.ts` | Update each domain file |
| `navigationPolicy.ts` | Update NAVIGATION_POLICIES |
| Components using `PermissionGuard` | Update permission codes |
| `permissionDescriptions.ts` | Sync descriptions |
