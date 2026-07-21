# Permission Catalog Changelog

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
