# ROLE FEATURE GAP ANALYSIS

## Authorization Module (Existing) vs Role Module (New)

| Feature | Authorization Module | Role Module | Required? |
|---------|---------------------|-------------|-----------|
| Role storage | `roles` table (entity) | `Role` enum | Both OK |
| User-role link | `user_roles` table | `user_role_assignments` table | Keep `user_roles` |
| Assignment reason | ❌ Missing | ✅ `assignment_reason` | ✅ Add |
| Assigned by | ❌ Missing | ✅ `created_by` | ✅ Add |
| Assigned at | ✅ `assigned_at` | ✅ `created_at` | Already exists |
| Duplicate protection | ✅ UNIQUE(user_id, role_id) | ✅ UNIQUE(user_id, role) | Already exists |
| Audit metadata | ✅ BaseEntity (created_at, updated_at, version) | ❌ No version | Already exists |
| Optimistic locking | ✅ version (BaseEntity) | ❌ Missing | Already exists |
| ID strategy | BIGSERIAL (BaseEntity) | BIGSERIAL | Already exists |
| equals/hashCode | ✅ ID-based, Hibernate-safe | ❌ Needs fix (already done) | Already fixed in auth |

## Features to Add to Authorization Module

### 1. `assignment_reason` on `user_roles`

**Purpose**: Business justification for role assignment (mandatory).

**Examples**: "Primary school administrator", "Content moderation responsibilities"

### 2. `assigned_by` on `user_roles`

**Purpose**: FK to users(id) — who assigned the role (nullable for system/bootstrap).

### 3. New Role Codes

The Role enum defines: `STUDENT, PARENT, TEACHER, ADMINISTRATOR, CONTENT_MANAGER, SYSTEM_ADMIN`

Current DB roles: `STUDENT, PARENT, TEACHER, ADMIN, MODERATOR, SUPER_ADMIN`

Need to add: `ADMINISTRATOR, CONTENT_MANAGER, SYSTEM_ADMIN`

## Decision

All gaps will be closed by extending the existing `authorization.*` entities. The `role.*` module will be removed entirely.
