# Permission Catalog Changelog

## V125 — Curriculum CRUD moved from CONTENT_MANAGER to ADMINISTRATOR

**Date:** 2026-08-03

Bounded context split (ADR-009): academic structure belongs to Platform Administration, educational content belongs to Content Studio.

### Changes

- **Seeded missing permission:** `PROGRAM_RESTORE` (referenced by `PermissionCode` and `ProgramController`, but absent from the `permissions` table since V12)
- **Revoked from CONTENT_MANAGER:** `CURRICULUM_CREATE`, `CURRICULUM_EDIT`, `CURRICULUM_PUBLISH`, `CURRICULUM_ARCHIVE`, `CURRICULUM_RESTORE`
- **Granted to ADMINISTRATOR:** the same five `CURRICULUM_*` CRUD codes, the `CURRICULUM_GRADE_SUBJECT_*` write set (CREATE/EDIT/DELETE/ACTIVATE/DEACTIVATE) and the full program lifecycle (`PROGRAM_CREATE/EDIT/DELETE/ACTIVATE/DEACTIVATE/RESTORE`) — previously only `PROGRAM_VIEW` was assigned (V44)
- **Unchanged for CONTENT_MANAGER:** `PROGRAM_VIEW`, `CURRICULUM_VIEW`, `CURRICULUM_GRADE_SUBJECT_VIEW` (Academic Context panel reads) and full `TOPIC_*`, `LESSON_*`, `ACTIVITY_*`, `QUESTION_*`, `QUIZ_*` content ownership

### Tests

- `AdministratorRbacChainIT` — CRITICAL_PERMISSIONS extended with curriculum/program lifecycle codes
- `ContentManagerRbacChainIT` (new) — required vs forbidden permission assertions (role_permissions, identity/me, PermissionService)
- `SystemAdminRbacChainIT` — fixed stale invariants (role_permissions model, catalog excludes deprecated, workspace permissions are derived)

## Catalog v1 (current)

**Date:** 2026-07-01
**Catalog version:** 1
**Schema version:** 1

### Changes from legacy state

- **Schema:** Added `status` column (ACTIVE / DEPRECATED / REMOVED)
- **Categories:** Added `ORGANIZATION`, `ASSESSMENT`, `GAMIFICATION`, `WORKSPACE`
- **New permissions:** ~80 new permissions added (user management, content domain, organizations, profiles, grades, gamification, references)
- **Deprecated:** ~52 legacy permissions marked DEPRECATED
- **Renamed:** `STAFF_PASSWORD_RESET` → `USER_RESET_PASSWORD`, `STAFF_FORCE_LOGOUT` → `USER_FORCE_LOGOUT`, `CLASS_MANAGE` → `CLASS_TEMPLATE_MANAGE` / `CLASS_LETTER_MANAGE`, `INVITATION_MANAGE` → `INVITATION_VIEW` / `INVITATION_CREATE` / `INVITATION_REVOKE`, `ONBOARDING_ACCESS` → `ONBOARDING_VIEW` / `ONBOARDING_ANSWER`
- **Category fixes:** V91 legacy permissions (SUPPORT → correct), V175 workspace permissions (SYSTEM → WORKSPACE)
- **Removed duplicates:** V91 entries that conflicted with later migrations

### Breaking changes

- `@PreAuthorize("hasAuthority('USER_MANAGE')")` must be replaced with specific `USER_VIEW`, `USER_CREATE`, `USER_EDIT`, `USER_DELETE`
- `@PreAuthorize("hasAuthority('USER_STATUS_MANAGE')")` → `USER_ACTIVATE` / `USER_DEACTIVATE`
- `@PreAuthorize("hasAuthority('QUESTION_MANAGE')")` → specific QUESTION_* codes
- `@PreAuthorize("hasAuthority('CLASS_MANAGE')")` → `CLASS_TEMPLATE_MANAGE` / `CLASS_LETTER_MANAGE`
- All `STAFF_*` permissions → `USER_*` equivalents
