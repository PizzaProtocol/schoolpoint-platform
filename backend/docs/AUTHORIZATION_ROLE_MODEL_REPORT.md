# AUTHORIZATION ROLE MODEL REPORT

## Current State

### Table: roles (V91 migration)

| Column | Type | Constraints | Entity Field |
|--------|------|-------------|--------------|
| id | BIGSERIAL | PK | `RoleEntity.id` |
| code | VARCHAR(50) | UNIQUE, NOT NULL | `RoleEntity.code` |
| name | VARCHAR(100) | NOT NULL | `RoleEntity.name` |
| description | VARCHAR(255) | nullable | `RoleEntity.description` |
| created_at | TIMESTAMPTZ | NOT NULL | (not mapped) |
| updated_at | TIMESTAMPTZ | NOT NULL | (not mapped) |
| version | BIGINT | NOT NULL | (not mapped) |

### Table: user_roles (V91 migration)

| Column | Type | Constraints | Entity Field |
|--------|------|-------------|--------------|
| id | BIGSERIAL | PK | `UserRoleEntity.id` (BaseEntity) |
| user_id | BIGINT | FK → users(id), NOT NULL | `UserRoleEntity.user` |
| role_id | BIGINT | FK → roles(id), NOT NULL | `UserRoleEntity.role` |
| assigned_at | TIMESTAMPTZ | NOT NULL | `UserRoleEntity.assignedAt` |
| created_at | TIMESTAMPTZ | NOT NULL | BaseEntity |
| updated_at | TIMESTAMPTZ | NOT NULL | BaseEntity |
| version | BIGINT | NOT NULL | BaseEntity |

### Constraints
- `uk_user_roles`: UNIQUE(user_id, role_id)
- Indexes: `idx_user_roles_user_id`, `idx_user_roles_role_id`

### Current Roles in System

| code | name | description |
|------|------|-------------|
| SUPER_ADMIN | Super Administrator | System bypass role with full access |
| ADMIN | Administrator | Administrative access with most permissions |
| MODERATOR | Moderator | Content moderation (no role management) |
| TEACHER | Teacher | Educational content and grade management |
| PARENT | Parent | View child progress and communicate |
| STUDENT | Student | Access learning materials and view own progress |

### Current Relationships

- `UserEntity` → `Set<UserRoleEntity> roles` (1:N via `user_id`)
- `UserRoleEntity` → `RoleEntity` (N:1 via `role_id`)
- `RoleEntity` → `Set<RolePermissionEntity> permissions` (1:N via `role_id`)
- `PermissionEntity` → `Set<RolePermissionEntity>` (1:N via `permission_id`)

### JWT Integration

- `IdentityService.login()` → `user.getRoles()` → extracts role codes → `jwtService.generateAccessToken(user, roles)`
- `UserDetailsServiceImpl.loadUserByUsername()` → `user.getRoles()` → maps to `SimpleGrantedAuthority("ROLE_" + code)`
- `RoleAuthorityConverter.toAuthorities()` → `user.getRoles()` → converts to Spring Security authorities

### Role Assignment Flow (Current)

1. `UserEntity.assignRole(RoleEntity)` — adds to in-memory collection
2. `userRepository.save(user)` — cascade persists to `user_roles`
3. Or: `AdminBootstrapService` → `user.assignRole(roleEntity)` → cascade save
