# PHASE 1: Identity-Authorization Separation

## Executive Summary

This document describes PHASE 1 of the architecture migration to separate identity (User) from authorization (Membership). This refactoring fixes critical architectural violations that prevented multi-tenant support and organization-scoped authorization.

## Problem Statement

### Original Architecture Violations

The previous architecture incorrectly stored authorization role inside the User identity aggregate, violating:

1. **Separation of identity and authorization** - User aggregate mixed identity concerns with authorization concerns
2. **Multi-tenant architecture principles** - Global role assignment prevented organization-scoped authorization
3. **Organization-scoped authorization** - One user could only have one role across all organizations
4. **Future multi-school membership support** - Architecture could not support users belonging to multiple schools

### Why Role Inside User is Architecturally Incorrect

**1. Violates Single Responsibility Principle**
- User aggregate should only manage identity: authentication credentials, account status, profile metadata
- Authorization is a cross-cutting concern that belongs in a separate bounded context
- Mixing concerns creates tight coupling between identity and authorization

**2. Breaks Multi-Tenant Architecture**
- Multi-tenant systems require tenant-scoped authorization boundaries
- Global role in User aggregate creates a single authorization context
- Prevents isolation between organizations (tenants)

**3. Prevents Multi-Organization Membership**
- Real-world scenario: A teacher can teach at multiple schools
- A parent can have children in multiple schools
- A student can transfer between schools while maintaining identity
- Single role field cannot represent these relationships

**4. Creates Authorization Leaks**
- User identity should be independent from authorization
- Changing role should not require modifying User aggregate
- Identity lifecycle (account activation, password reset) should be independent from authorization lifecycle

## Solution Architecture

### Separated Aggregates

#### User Aggregate (Identity-Only)

**Location:** `ru.ildar.schoolpoint.identity.domain.model.User`

**Responsibilities:**
- Authentication credentials (username, passwordHash)
- Email verification status
- Account lifecycle state (ACTIVE, SUSPENDED, ARCHIVED)
- Password lifecycle (tokenVersion, mustChangePassword)
- Profile metadata (displayName, gender, avatarUrl)

**Forbidden Responsibilities:**
- Role assignment (belongs to Membership)
- Organization membership (belongs to Membership)
- Authorization logic (belongs to Membership)

**Key Fields:**
- id (Long)
- username (String)
- email (String)
- passwordHash (String)
- displayName (String)
- status (AccountStatus)
- tokenVersion (Integer)
- mustChangePassword (boolean)
- emailVerified (Boolean)
- bootstrapAccount (boolean)

#### Membership Aggregate (Authorization-Only)

**Location:** `ru.ildar.schoolpoint.organization.domain.model.Membership`

**Responsibilities:**
- Organization membership (aggregate root)
- Organization-scoped role assignment
- Membership lifecycle state (ACTIVE, SUSPENDED, REMOVED)
- Invariant enforcement
- Lifecycle state machine

**Forbidden Responsibilities:**
- User identity (belongs to User in identity context)
- Authentication (belongs to identity context)
- Invitation management (belongs to onboarding context)

**Key Fields:**
- id (MembershipId - UUID-based value object)
- userId (UserId - UUID-based value object)
- organizationId (OrganizationId - UUID-based value object)
- role (MembershipRole - STUDENT, TEACHER, PARENT, ADMIN)
- status (MembershipStatus - ACTIVE, SUSPENDED, REMOVED)
- joinedAt (LocalDateTime)

### Enums

#### MembershipRole

**Location:** `ru.ildar.schoolpoint.organization.domain.model.MembershipRole`

**Values:**
- STUDENT
- TEACHER
- PARENT
- ADMIN

**Design Notes:**
- Organization-scoped, not global
- A user can have different roles in different organizations
- Role assignment must come from invitation type or admin action, never from public API

#### MembershipStatus

**Location:** `ru.ildar.schoolpoint.organization.domain.model.MembershipStatus`

**Values:**
- ACTIVE - User is active member of organization
- SUSPENDED - User membership temporarily suspended by admin
- REMOVED - User membership removed (cannot be reactivated)

**State Machine Invariants:**
- Only ACTIVE membership can be suspended
- Only SUSPENDED membership can be activated
- REMOVED membership cannot be reactivated
- REMOVED membership cannot be suspended

### Identifiers

#### MembershipId

**Location:** `ru.ildar.schoolpoint.organization.domain.identifier.MembershipId`

**Design:**
- UUID-based value object
- Immutable
- Type-safe
- Simple and explicit (no inheritance, no frameworks)

**Benefits over Long:**
- Non-enumerable - cannot guess other IDs
- Shard-friendly - can distribute across databases
- Distributed-system friendly - no central ID generation
- Security - doesn't leak information about system size

#### UserId

**Location:** `ru.ildar.schoolpoint.organization.domain.identifier.UserId`

**Design:**
- UUID-based value object referencing User from identity context
- Same benefits as MembershipId

#### OrganizationId

**Location:** `ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId`

**Design:**
- UUID-based value object for Organization aggregate
- Same benefits as MembershipId

### Membership Lifecycle

#### Factory Method

```java
Membership.create(UserId userId, OrganizationId organizationId, MembershipRole role)
```

**Enforces:**
- Non-null userId, organizationId, role
- Generates MembershipId at creation time
- Initializes ACTIVE state
- Sets joinedAt timestamp

#### Domain Behaviors

**suspend()**
- Suspends membership temporarily
- Can be reactivated via activate()
- Invariant: Only ACTIVE membership can be suspended
- Invariant: Cannot suspend REMOVED membership

**activate()**
- Reactivates suspended membership
- Invariant: Only SUSPENDED membership can be activated
- Invariant: Cannot activate REMOVED membership

**remove()**
- Soft delete - membership is removed, not deleted
- Cannot be reactivated after removal
- Invariant: Cannot remove already removed membership

**Query Methods**
- isActive() - returns true if status is ACTIVE
- isSuspended() - returns true if status is SUSPENDED
- isRemoved() - returns true if status is REMOVED
- hasRole(MembershipRole) - returns true if membership has specified role

## How This Fixes Multi-Tenant and Authorization Problems

### Multi-Tenant Support

**Before:**
- User had global role field
- One role per user across all organizations
- No tenant isolation

**After:**
- Role is scoped to organization via Membership aggregate
- One user can have multiple Memberships
- Each Membership represents tenant-scoped authorization
- Tenant isolation achieved through organizationId in Membership

### Organization-Scoped Authorization

**Before:**
- Authorization checks used User.role
- No way to determine authorization context
- Cannot distinguish between organizations

**After:**
- Authorization checks use Membership.role within organization context
- Authorization is always scoped to organization
- Application service retrieves Membership by (userId, organizationId)
- Role is only meaningful within organization context

### Multi-School Membership Support

**Before:**
- User could only belong to one school
- Role was global, not per-school
- Transfers required role changes

**After:**
- User can have multiple Memberships across different organizations
- Each Membership has independent role and status
- Transfers are simple: create new Membership, remove old Membership
- User identity remains constant across all organizations

## Architecture Principles Applied

### Domain-Driven Design

- **Bounded Contexts:** Identity context (User) separate from Organization context (Membership)
- **Aggregates:** User and Membership are separate aggregate roots with clear boundaries
- **Value Objects:** MembershipId, UserId, OrganizationId are type-safe value objects
- **Factory Methods:** Membership.create() enforces invariants at creation time
- **Encapsulation:** No public setters, domain methods enforce invariants

### Clean Architecture

- **Domain Model Only:** PHASE 1 focuses on domain model without persistence concerns
- **No JPA Pollution:** Domain model is plain Java, no @Entity, @Column annotations
- **Separation of Concerns:** Identity and authorization are completely separate
- **Dependency Rule:** Domain does not depend on infrastructure

### Pragmatic DDD

- **Simple Over Generic:** No base classes, no abstract hierarchies, no frameworks
- **Explicit Over Implicit:** Plain Java, explicit types, clear method names
- **Production-Grade:** Proper invariant enforcement, clear error messages
- **Maintainable:** Code is understandable in 30 seconds, no overengineering

## Package Structure

```
organization/
├── domain/
│   ├── model/
│   │   ├── Membership.java
│   │   ├── MembershipRole.java
│   │   └── MembershipStatus.java
│   └── identifier/
│       ├── MembershipId.java
│       ├── UserId.java
│       └── OrganizationId.java
```

## Next Steps (PHASE 2)

PHASE 1 completed the domain model separation. PHASE 2 will:

1. Add JPA annotations to domain model for persistence
2. Create AttributeConverters for value object identifiers
3. Implement MembershipRepository
4. Update application services to use Membership for authorization
5. Update authentication flow to load Membership for role checks
6. Create database migration for memberships table
7. Update existing User records to create corresponding Memberships
8. Remove role field from users table

## Summary

PHASE 1 successfully separated identity (User) from authorization (Membership) by:

1. **Verified User is identity-only** - No role field, no organization references
2. **Created Membership aggregate** - Organization-scoped authorization with proper lifecycle
3. **Created MembershipRole enum** - STUDENT, TEACHER, PARENT, ADMIN
4. **Created MembershipStatus enum** - ACTIVE, SUSPENDED, REMOVED with state machine invariants
5. **Created MembershipId value object** - UUID-based, type-safe identifier
6. **Implemented domain behaviors** - suspend(), activate(), remove() with invariant enforcement
7. **Used factory method** - Membership.create() enforces construction invariants
8. **Kept architecture simple** - Plain Java, no frameworks, no JPA pollution in domain

This architecture fixes multi-tenant and authorization problems by:
- Making authorization organization-scoped via Membership aggregate
- Enabling multi-organization membership through one-to-many User-to-Membership relationship
- Separating identity lifecycle from authorization lifecycle
- Providing clear tenant isolation through organizationId in Membership

The domain model is now ready for PHASE 2 (persistence layer) and PHASE 3 (application service integration).
