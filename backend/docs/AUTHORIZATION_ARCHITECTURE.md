# SchoolPoint Authorization Architecture

## Authorization Principles

### Resource Ownership Model

**Core Principle**: Resources are owned by specific roles/users and access is granted based on ownership and role hierarchy.

**Ownership Rules**:
- **Courses**: Owned by TEACHERs who created them
- **Assignments**: Owned by TEACHERs who created them
- **Student Profiles**: Owned by STUDENTs themselves, viewable by TEACHERs and PARENTs
- **Teacher Profiles**: Owned by TEACHERs themselves, viewable by ADMINs
- **Grades**: Owned by TEACHERs who assigned them, viewable by STUDENTs and PARENTs

### Role Responsibilities

**ADMIN**:
- Full system access
- Can bypass all ownership restrictions
- Can manage users, roles, and system configuration
- Can view all data across all scopes
- Cannot be restricted by ownership rules

**TEACHER**:
- Can create and manage own courses
- Can create and manage own assignments
- Can view and grade students in their courses
- Cannot access other teachers' courses without explicit permission
- Cannot modify student personal information

**STUDENT**:
- Can view own profile and grades
- Can access enrolled courses
- Can submit assignments
- Cannot access other students' data
- Cannot modify course content

**PARENT**:
- Can view their children's profiles and grades
- Can view children's assignments
- Cannot modify educational content
- Cannot access other students' data

### Access Hierarchy

```
ADMIN (highest)
├── Can access everything
├── Can bypass ownership
└── Cannot be restricted

TEACHER
├── Own courses and assignments
├── Can view students in own courses
└── Cannot access other teachers' resources

PARENT
├── View children's data
└── Cannot modify educational content

STUDENT (lowest)
├── View own data
└── Cannot access others' data
```

### Admin Override Policy

**Principle**: ADMIN role has system-wide access and can bypass all ownership restrictions.

**Implementation**:
- All authorization checks must first verify if user is ADMIN
- If ADMIN, access is granted immediately
- Non-ADMIN users are subject to ownership validation
- Centralized in AuthorizationService to avoid scattered logic

### Future Scalability Considerations

**Multi-Tenancy Preparation**:
- Avoid assumptions that all users belong to same scope
- Prepare for school/organization isolation
- Design ownership model to support tenant-level scoping
- Avoid globally accessible resources

**Extensibility**:
- AuthorizationService should be easily extensible
- New roles can be added without major refactoring
- Ownership rules should be configurable per entity type
- Permission system should support fine-grained controls if needed

## Architecture Decisions

### Why Service Layer Authorization?

- Centralized permission logic
- Testable in isolation
- Reusable across controllers
- Avoids controller bloat
- Enables future AOP/interceptor patterns

### Why CurrentUser Abstraction?

- Decouples application layer from Spring Security
- Avoids repeated UserDetails parsing
- Provides type-safe user context
- Enables JWT-based optimization
- Testable without full security context

### Why Ownership Model?

- Clear resource ownership semantics
- Enables access control without complex RBAC
- Scalable to multi-tenant scenarios
- Understandable for developers
- Maps naturally to domain concepts
