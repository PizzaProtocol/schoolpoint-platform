# Security Model

## Current Implementation

### Authentication

- **JWT-based stateless authentication** (HS256, JJWT 0.12.6)
- **Token type:** Access token only (no refresh tokens)
- **Claims:** sub (userId), iss, aud, type="access", tokenVersion, iat, exp, jti
- **Expiration:** Configurable, hard-capped at 30 days
- **Invalidation:** Via tokenVersion increment on password change / admin reset
- **Password hashing:** BCrypt strength 12 via PasswordEncoderFacade
- **Session:** STATELESS (no HTTP sessions)

### Login Flow

```
POST /api/v1/identity/login
  → LoginIdentifierResolver (username or email, case-insensitive)
  → PasswordService.matches()
  → AccountStatusValidator (must be ACTIVE)
  → PasswordExpirationPolicy (SYSTEM_ADMIN: 90-day expiry)
  → JwtService.generateAccessToken()
  → Audit log (LOGIN_SUCCESS / LOGIN_FAILED)
  → Response: { token, type, expiresIn, identity }
```

### Authorization: PBAC (Permission-Based Access Control)

**Single source of truth:** `permission-catalog.yaml`

**Permission resolution algorithm:**
1. SYSTEM_ADMIN → ALL active permissions from catalog (bypasses role_permissions)
2. Others → UNION of:
   - Role permissions (role_permissions table)
   - Direct user permissions (user_permission_assignments table)
   - Temporary grants (permission_grants table, active, non-expired)
   - Workspace permission (derived from primary role)

**160+ permission codes** organized by resource:
- DASHBOARD_* (5), USER_* (9), ROLE_* (6), PERMISSION_* (6)
- AUDIT_* (2), SETTINGS_* (2), SYSTEM_ADMIN_* (5)
- TOPIC_* (8), LESSON_* (7), ACTIVITY_* (7), EXERCISE_* (7)
- QUIZ_* (10), QUESTION_* (9), HOMEWORK_* (6)
- PROGRAM_* (7), CURRICULUM_GRADE_SUBJECT_* (6)
- And many more...

**Permission categories (13):**
USERS, SECURITY, AUDIT, SETTINGS, DASHBOARD, CURRICULUM, ORGANIZATION, ASSESSMENT, GAMIFICATION, WORKSPACE, REPORTS, INFRASTRUCTURE, EDUCATION_SYSTEM

**Permission domains (16):**
DASHBOARD, USERS, SECURITY, AUDIT, SETTINGS, INFRASTRUCTURE, SYSTEM, ORGANIZATION, IDENTITY, ONBOARDING, CURRICULUM, ASSESSMENT, GAMIFICATION, WORKSPACE, REPORTING, EDUCATION_SYSTEM

### Roles (6)

| Role | Email Required | Description |
|------|----------------|-------------|
| SYSTEM_ADMIN | Yes | Platform superuser (all permissions) |
| ADMINISTRATOR | Yes | School administrator |
| CONTENT_MANAGER | Yes | Curriculum/content manager |
| TEACHER | Yes | Teacher |
| STUDENT | No | Student |
| PARENT | Yes | Parent/guardian |

### @PreAuthorize Pattern

All controllers use consistent SpEL expressions:
```java
@PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_EDIT)")
```

### Object-Level Authorization

**Four patterns in use:**

1. **AuthorizationService.requireOwnership()** — `currentUser.userId().equals(resourceOwnerId)`, supports OWNERSHIP_BYPASS
2. **LessonAccessGuard** — direct ownership check on lessons, throws AccessDeniedException
3. **GradeAuthorizationChecker/Policy** — role-based bypass + ownership checks
4. **PermissionResolver** — imperative permission checks in services

### Password Policies

**Standard (regular users):**
- Min 8, max 128 characters
- At least one uppercase, lowercase, digit, special character
- No whitespace, ASCII whitelist

**Admin (privileged accounts):**
- Min 12 characters
- Same complexity requirements
- Strict mode forced in production

**SYSTEM_ADMIN password expiration:** 90 days (configurable)

### Must-Change-Password Flow

When `mustChangePassword=true`, only these operations are allowed:
- PASSWORD_CHANGE
- EMAIL_CHANGE
- SELF_VIEW (identity/me, profile, preferences)
- LOGOUT

All other requests return 403.

### Delegation System

- **DelegationRuleEntity** — defines which roles can delegate which permissions
- **PermissionGrantEntity** — time-bound delegated permissions with expiry
- **DelegationPolicy** — protects SECURITY category from delegation

## Critical Security Rules

1. **Never assume a generic permission means access to every object.** Always verify object-level authorization.
2. **Every query returning user-owned content must be checked for object/scope isolation.**
3. **Media/document/asset endpoints must verify the parent lesson's access model.**
4. **Tests must model multiple users** (User A owns X, User B attempts access → denied).
5. **Never expose JWTs, passwords, or secrets in logs or documentation.**
6. **Never weaken security to make tests pass.**
7. **Never make private content public to simplify access.**

## Known Issues

- SecurityDebugController exposes authorities to any authenticated user.
- SetupController lacks @PreAuthorize annotations.
- No brute-force protection on login endpoint.
- No CSRF protection (acceptable for stateless JWT APIs).
- CORS allows all headers (`*`).
- OWNERSHIP_BYPASS authority exists in code but is never defined in PermissionCode.
- Excessive diagnostic logging at INFO level in production code.
- `.env` file contains credentials in repository (SMTP_PASSWORD, RESEND_API_KEY).

## Needs Verification

- Whether all endpoints that return user-owned content have object-level checks.
- Whether the draft lesson data leak (agent.md 9.1) is fully resolved.
- Whether the lesson document access vulnerability (agent.md 9.2) is fully resolved.
- Whether the media asset access vulnerability (agent.md 9.3) is fully resolved.
