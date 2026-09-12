# Known Issues

## ISSUE-001 — SecurityDebugController Exposed in Production

**Status:** Confirmed

**Area:** Backend Security

**Symptoms:** Any authenticated user (including STUDENT) can access `/api/debug/security` and enumerate all permission authorities.

**Root cause:** `SecurityDebugController` has no profile restriction, @DevelopmentComponent annotation, or endpoint blocking. Uses `@PreAuthorize("isAuthenticated()")` which allows any authenticated user.

**Affected files:** `bootstrap/SecurityDebugController.java`

**Fix:** Add profile restriction or remove from production code.

## ISSUE-002 — SetupController Without Authorization

**Status:** Confirmed

**Area:** Backend Security

**Symptoms:** `/api/v1/setup/status` and `/api/v1/setup/initial-admin` lack @PreAuthorize annotations.

**Root cause:** No method-level security on setup endpoints.

**Affected files:** `setup/controller/SetupController.java`

**Fix:** Add authorization checks or ensure other protection mechanisms.

## ISSUE-003 — .env File Contains Credentials

**Status:** Confirmed

**Area:** Backend Security

**Symptoms:** `SMTP_PASSWORD` and `RESEND_API_KEY` committed to version control.

**Root cause:** .env file not properly excluded from git.

**Affected files:** `backend/.env`

**Fix:** Remove from git history, add to .gitignore, rotate credentials.

## ISSUE-004 — No Brute-Force Protection on Login

**Status:** Confirmed

**Area:** Backend Security

**Symptoms:** Login endpoint has no rate limiting or account lockout.

**Root cause:** Only email change operations have rate limiting.

**Fix:** Add rate limiting to login endpoint.

## ISSUE-005 — CORS Allows All Headers

**Status:** Confirmed

**Area:** Backend Security

**Symptoms:** `configuration.setAllowedHeaders(List.of("*"))` accepts any header.

**Root cause:** Permissive CORS configuration.

**Fix:** Restrict to known headers.

## ISSUE-006 — Excessive Diagnostic Logging in Production

**Status:** Confirmed

**Area:** Backend

**Symptoms:** JwtAuthenticationFilter, RoleAuthorityConverter, MustChangeAuthorizationManager log at INFO level with full authority lists.

**Root cause:** Diagnostic logging left at INFO level.

**Fix:** Move to DEBUG level or remove.

## ISSUE-007 — Lesson Editor Has No General Undo/Redo

**Status:** Confirmed

**Area:** Frontend / Lesson Editor

**Symptoms:** No Cmd+Z for text edits or block insertions/deletions. Only drawing-specific undo exists.

**Root cause:** V1 design limitation.

**Fix:** Implement general undo/redo stack.

## ISSUE-008 — Single DRAWING Block Per Lesson

**Status:** Confirmed

**Area:** Frontend / Lesson Editor

**Symptoms:** All ink strokes accumulate in one DRAWING block. Code comments explicitly note V1 limitation.

**Root cause:** V1 design constraint.

**Fix:** Architectural change needed for multiple drawing surfaces.

## ISSUE-009 — QuizController Only Exposes List Endpoint

**Status:** Confirmed

**Area:** Assessment

**Symptoms:** QuizController only has GET (list) endpoint. Full CRUD not wired at controller level.

**Root cause:** Incomplete API exposure.

**Fix:** Wire remaining QuizBuilderService methods to controller.

## ISSUE-010 — Audit Silent Failures

**Status:** Confirmed

**Area:** Audit

**Symptoms:** AuditEventListener catches all exceptions and only logs them. Business operations succeed but audit records may be lost.

**Root cause:** Design decision to not propagate audit failures.

**Fix:** Add alerting mechanism for audit persistence failures.

## ISSUE-011 — Generic Audit Events for Navigation Changes

**Status:** Confirmed

**Area:** Audit / Navigation

**Symptoms:** All navigation mutations use SYSTEM_SETTING_UPDATED. Not distinguishable by event type.

**Root cause:** No dedicated navigation event types.

**Fix:** Create NAVIGATION_ITEM_CREATED, NAVIGATION_MODULE_DELETED etc.

## ISSUE-012 — ScreenPermissionFilter Throws IllegalStateException

**Status:** Confirmed

**Area:** Navigation

**Symptoms:** If a screen has no permission mapping, the filter throws IllegalStateException, crashing navigation tree building for ALL users.

**Root cause:** Runtime validation instead of startup-only validation.

**Fix:** Handle gracefully or ensure startup validator always runs first.

## ISSUE-013 — FILL_GAPS Inline Gap Overflow / Misalignment (Resolved)

**Status:** Fixed and browser-verified (2026-09-05)

**Area:** Frontend / Content Studio (FILL_GAPS)

**Symptoms:** `ANSWER_PLACEHOLDER` gap widget in `FillGapsInlineEditor` overflowed its box and could render far to the right of the inline text flow; long gap words visually matched ordinary bold text and the intended input boundaries were not respected.

**Root cause:** The wrapped gap `<span>` (label) was a flex item with the default `min-width: auto`, which prevents flex items from shrinking below their min-content size. Combined with `white-space: nowrap` on the label, its intrinsic width forced the `inline-flex` inner box past the intended `max-width: 280px`, breaking containment.

**Affected files:** `frontend/src/features/content-studio/exercises/components/FillGapsInlineEditor.tsx`

**Fix:** Label style set to `flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`. Inner box stays `display: inline-flex; min-width: 140px; max-width: 280px; height: 36px; overflow: hidden`.

**Verification:** Computed styles/dimensions measured in the real running app (Playwright headless Chromium): label computed `min-width: 0px`, `flex-shrink: 1`; short values stay at 140px; long values grow up to content; very long values are capped at 280px with the label clipped (scrollWidth 297px > clientWidth 254px, ellipsis applied); no page-level horizontal overflow.

## Historical Issues (from agent.md)

- Draft lessons data leak (agent.md 9.1) — Needs verification if fully resolved
- Lesson document access vulnerability (agent.md 9.2) — Needs verification
- Media asset access vulnerability (agent.md 9.3) — Needs verification
- Drawing color applied one stroke late — Partially addressed by pointerdown capture
- Intersecting lines cannot be deleted — splitStrokesByEraser handles per-stroke independently
- React Query 401 before login — Fixed via auth-aware enabled guards
- sortOrder=0 validation — Fixed (@PositiveOrZero)
- Permission enum mismatch — Needs verification
