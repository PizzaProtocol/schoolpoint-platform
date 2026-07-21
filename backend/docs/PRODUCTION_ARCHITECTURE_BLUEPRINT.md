# SchoolPoint Production Architecture Blueprint
## Enterprise SaaS Multi-Tenant Platform Redesign

**Version:** 1.0  
**Date:** 2026-05-22  
**Status:** Target Architecture Design  
**Author:** Principal/Staff Software Architect

---

# Executive Summary

This document defines the target production-grade architecture for SchoolPoint, transitioning from a monolithic CRUD-based system to an enterprise SaaS platform supporting 1000+ schools with proper multi-tenancy, bounded contexts, event-driven architecture, and domain-driven design principles.

**Key Architectural Shifts:**
- Identity ↔ Organization separation
- Bounded context isolation
- Event-driven integration
- Multi-tenant hierarchy support
- Invitation-based onboarding
- Enterprise RBAC
- Audit-first design
- Modular monolith → Microservice-ready

---

# 1. TARGET BOUNDED CONTEXTS

## 1.1 Context Map Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                     SchoolPoint Platform                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   Identity   │  │ Organization │  │  Membership  │          │
│  │   Context    │◄─┤   Context    │◄─┤   Context    │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
│         │                 │                 │                   │
│         │                 │                 │                   │
│         ▼                 ▼                 ▼                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │  Onboarding  │  │   Learning   │  │ Administration│          │
│  │   Context    │  │   Context    │  │   Context    │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
│                                                                   │
└─────────────────────────────────────────────────────────────────┘
```

## 1.2 Identity Context

**Purpose:** Pure identity management - authentication, credential lifecycle, identity verification

**Owned Aggregates:**
- `User` (identity-only, no organization data)
- `Credential` (password history, security events)
- `EmailVerification` (verification tokens)
- `PasswordReset` (reset tokens)
- `SecurityEvent` (audit trail for security events)

**Responsibilities:**
- User authentication (login, logout)
- Credential management (password changes, resets)
- Email verification
- Account lifecycle (activation, suspension, deletion)
- Security event logging
- Token generation/validation
- SSO integration points

**Forbidden Responsibilities:**
- NO organization membership data
- NO role assignments (roles live in Membership Context)
- NO organization-specific fields
- NO profile data (profile lives in appropriate context)
- NO permission checks (authorization lives in Membership Context)

**Published Events:**
- `UserCreated` (userId, username, email, createdAt)
- `UserActivated` (userId, activatedAt, activatedBy)
- `UserSuspended` (userId, suspendedAt, suspendedBy, reason)
- `UserDeleted` (userId, deletedAt, deletedBy)
- `PasswordChanged` (userId, changedAt, changedBy)
- `EmailVerified` (userId, verifiedAt)
- `SecurityEventOccurred` (userId, eventType, metadata, timestamp)

**Consumed Events:**
- `MembershipCreated` (to trigger welcome email)
- `OrganizationDeleted` (to cleanup user if no other memberships)

**Invariants:**
- Username globally unique across platform
- Email globally unique (when present)
- Password hash always BCrypt
- Token version increments on credential changes
- Deleted users cannot be reactivated (create new user instead)
- Email verification required for adult accounts

**Integration Contracts:**
- **Membership Context:** Provides userId for membership creation
- **Onboarding Context:** Receives userId for onboarding initiation
- **Administration Context:** Receives security events for compliance

---

## 1.3 Organization Context

**Purpose:** Organization hierarchy, tenant management, organizational structure

**Owned Aggregates:**
- `Organization` (tenant root)
- `OrganizationHierarchy` (district → school relationships)
- `OrganizationSettings` (tenant-specific configuration)
- `OrganizationAuditLog` (org-level audit trail)

**Responsibilities:**
- Organization lifecycle (creation, suspension, deletion)
- Hierarchy management (district-school relationships)
- Tenant configuration (settings, policies)
- Organization-level audit logging
- Tenant isolation enforcement
- Cross-organization relationship validation

**Forbidden Responsibilities:**
- NO user identity data
- NO membership assignments (lives in Membership Context)
- NO role definitions (lives in Membership Context)
- NO learning data (lives in Learning Context)

**Published Events:**
- `OrganizationCreated` (organizationId, name, type, parentId, createdAt)
- `OrganizationSuspended` (organizationId, suspendedAt, suspendedBy, reason)
- `OrganizationDeleted` (organizationId, deletedAt, deletedBy)
- `OrganizationHierarchyChanged` (organizationId, newParentId, changedAt)
- `OrganizationSettingsChanged` (organizationId, settings, changedAt)

**Consumed Events:**
- `DistrictCreated` (to initialize school hierarchy)
- `OrganizationDeleted` (to cascade to child organizations)

**Invariants:**
- OrganizationId globally unique
- Hierarchy is a tree (no cycles)
- Cannot delete organization with active members
- Cannot delete organization with active learning data
- Settings changes are audited
- Parent organization must exist (except root districts)

**Integration Contracts:**
- **Membership Context:** Provides organizationId for membership creation
- **Learning Context:** Provides organizationId for data isolation
- **Administration Context:** Provides organizationId for compliance reporting

---

## 1.4 Membership Context

**Purpose:** User-organization relationships, role assignments, permissions, authorization

**Owned Aggregates:**
- `Membership` (user-org relationship with role)
- `Role` (role definitions with permissions)
- `Permission` (granular permissions)
- `DelegatedAccess` (temporary permission grants)
- `MembershipAuditLog` (membership-level audit trail)

**Responsibilities:**
- Membership lifecycle (creation, suspension, termination)
- Role assignment/revocation
- Permission evaluation
- Authorization checks
- Delegated access management
- Cross-organization membership validation
- Membership audit logging

**Forbidden Responsibilities:**
- NO user identity data (userId only)
- NO organization data (organizationId only)
- NO authentication (lives in Identity Context)
- NO learning data access (authorization only)

**Published Events:**
- `MembershipCreated` (membershipId, userId, organizationId, role, createdAt)
- `MembershipSuspended` (membershipId, suspendedAt, suspendedBy, reason)
- `MembershipTerminated` (membershipId, terminatedAt, terminatedBy, reason)
- `RoleAssigned` (membershipId, roleId, assignedAt, assignedBy)
- `RoleRevoked` (membershipId, roleId, revokedAt, revokedBy)
- `PermissionGranted` (membershipId, permission, grantedAt, grantedBy)
- `DelegatedAccessCreated` (delegationId, fromMembershipId, toMembershipId, permissions, expiresAt)

**Consumed Events:**
- `UserCreated` (to create initial membership if invited)
- `UserDeleted` (to cleanup memberships)
- `OrganizationDeleted` (to cleanup memberships)
- `InvitationAccepted` (to create membership)

**Invariants:**
- MembershipId globally unique
- User can have multiple memberships across organizations
- Role is scoped to membership (not user)
- Cannot have duplicate active memberships for same user-org pair
- Terminated memberships cannot be reactivated (create new)
- Delegated access always expires
- Permission checks are tenant-scoped

**Integration Contracts:**
- **Identity Context:** Receives userId for membership queries
- **Organization Context:** Receives organizationId for membership queries
- **Learning Context:** Provides authorization checks
- **Onboarding Context:** Provides membership for onboarding

---

## 1.5 Onboarding Context

**Purpose:** Invitation-based user onboarding, workflow orchestration, profile completion

**Owned Aggregates:**
- `Invitation` (invitation tokens, expiration, acceptance)
- `OnboardingWorkflow` (workflow state machine)
- `OnboardingStep` (individual onboarding steps)
- `ProfileCompletion` (profile completion tracking)

**Responsibilities:**
- Invitation creation/management
- Invitation acceptance/rejection
- Onboarding workflow orchestration
- Profile completion tracking
- Email delivery for invitations
- Onboarding state management
- Quiz-based onboarding (for students)

**Forbidden Responsibilities:**
- NO user identity creation (lives in Identity Context)
- NO membership creation (lives in Membership Context)
- NO role assignment (lives in Membership Context)
- NO learning data (lives in Learning Context)

**Published Events:**
- `InvitationCreated` (invitationId, organizationId, role, email, expiresAt, createdBy)
- `InvitationAccepted` (invitationId, userId, acceptedAt)
- `InvitationRejected` (invitationId, rejectedAt, reason)
- `InvitationExpired` (invitationId, expiredAt)
- `InvitationRevoked` (invitationId, revokedAt, revokedBy)
- `OnboardingStarted` (onboardingId, userId, membershipId, startedAt)
- `OnboardingCompleted` (onboardingId, userId, membershipId, completedAt)
- `OnboardingStepCompleted` (onboardingId, stepId, completedAt)

**Consumed Events:**
- `UserCreated` (to link invitation to user)
- `MembershipCreated` (to start onboarding workflow)

**Invariants:**
- InvitationId globally unique
- Invitation tokens are cryptographically secure
- Invitations expire (configurable TTL)
- Single-use invitations (consumed on acceptance)
- Cannot accept expired invitation
- Cannot accept revoked invitation
- Onboarding workflow is idempotent
- Profile completion is tracked per membership

**Integration Contracts:**
- **Identity Context:** Triggers user creation on invitation acceptance
- **Membership Context:** Creates membership on invitation acceptance
- **Organization Context:** Validates organization exists for invitation
- **Learning Context:** Receives onboarding completion for student setup

---

## 1.6 Administration Context

**Purpose:** Platform administration, compliance reporting, system configuration

**Owned Aggregates:**
- `SystemConfiguration` (platform-wide settings)
- `ComplianceReport` (audit/compliance reports)
- `SystemAuditLog` (platform-level audit trail)
- `AdminAction` (admin-initiated actions)

**Responsibilities:**
- Platform configuration
- Compliance reporting
- System audit logging
- Admin action tracking
- Cross-context orchestration for admin operations
- Data export/compliance requests

**Forbidden Responsibilities:**
- NO business logic from other contexts
- NO direct data mutation in other contexts (use events)
- NO authentication (lives in Identity Context)
- NO authorization (lives in Membership Context)

**Published Events:**
- `SystemConfigurationChanged` (configurationId, settings, changedAt, changedBy)
- `ComplianceReportGenerated` (reportId, type, period, generatedAt)
- `AdminActionInitiated` (actionId, type, targetContext, initiatedAt, initiatedBy)

**Consumed Events:**
- All security events from Identity Context
- All audit events from all contexts
- All organization lifecycle events
- All membership lifecycle events

**Invariants:**
- All admin actions are audited
- Compliance reports are immutable
- System configuration changes require approval
- Admin actions are rate-limited
- Sensitive operations require multi-factor authentication

**Integration Contracts:**
- **All Contexts:** Consumes audit events for compliance
- **Identity Context:** Validates admin permissions
- **Membership Context:** Validates admin roles

---

## 1.7 Learning Context

**Purpose:** Learning management, grades, courses, questions, student progress

**Owned Aggregates:**
- `Course` (course definition)
- `Enrollment` (student-course enrollment)
- `Grade` (student grades)
- `Question` (question bank)
- `QuestionAttempt` (student question attempts)
- `StudentProgress` (progress tracking)
- `ParentStudentRelationship` (parent-student links)
- `TeacherAssignment` (teacher-course assignments)

**Responsibilities:**
- Course management
- Student enrollment
- Grade management
- Question bank management
- Student progress tracking
- Parent-student relationship management
- Teacher assignment management
- Learning analytics

**Forbidden Responsibilities:**
- NO user identity data (userId only)
- NO organization data (organizationId only)
- NO authentication (lives in Identity Context)
- NO authorization (lives in Membership Context)

**Published Events:**
- `CourseCreated` (courseId, organizationId, name, createdAt, createdBy)
- `EnrollmentCreated` (enrollmentId, studentId, courseId, enrolledAt)
- `GradeRecorded` (gradeId, studentId, courseId, value, recordedAt, recordedBy)
- `QuestionCreated` (questionId, organizationId, subject, difficulty, createdAt)
- `QuestionAttempted` (attemptId, studentId, questionId, result, attemptedAt)
- `StudentProgressUpdated` (studentId, courseId, progress, updatedAt)
- `ParentStudentRelationshipCreated` (relationshipId, parentId, studentId, createdAt)
- `TeacherAssignmentCreated` (assignmentId, teacherId, courseId, organizationId, createdAt)

**Consumed Events:**
- `MembershipCreated` (to auto-enroll if configured)
- `MembershipTerminated` (to cleanup enrollments)
- `OnboardingCompleted` (to initialize student progress)

**Invariants:**
- All learning data is organization-scoped
- Grades are immutable once recorded (correction creates new entry)
- Parent-student relationships are organization-scoped
- Teacher assignments are organization-scoped
- Cannot delete course with active enrollments
- Question attempts are immutable
- Progress is calculated, not stored (derived from attempts)

**Integration Contracts:**
- **Identity Context:** Receives userId for data queries
- **Organization Context:** Receives organizationId for data isolation
- **Membership Context:** Provides authorization checks

---

# 2. TARGET DOMAIN MODEL

## 2.1 User Aggregate (Identity Context)

**Aggregate Root:** `User`

**Fields:**
```java
public class User {
    private UserId id;                    // Aggregate identifier
    private Username username;            // Globally unique
    private Email email;                  // Optional, globally unique when present
    private PasswordHash passwordHash;    // BCrypt hash
    private DisplayName displayName;      // Display name
    private TokenVersion tokenVersion;    // For JWT invalidation
    private AccountStatus status;         // ACTIVE, SUSPENDED, DELETED
    private EmailVerificationStatus emailVerification; // VERIFIED, UNVERIFIED, N/A
    private boolean mustChangePassword;   // Force password change
    private boolean bootstrapAccount;     // System-generated marker
    private LocalDateTime createdAt;
    private LocalDateTime statusChangedAt;
    private ActorSnapshot statusChangedBy; // Immutable snapshot
    
    // Value objects (NO entities)
    private List<CredentialHistoryEntry> credentialHistory;
}
```

**Invariants:**
- Username is globally unique and normalized (lowercase, trimmed)
- Email is globally unique when present (normalized)
- Password hash is always BCrypt
- Token version increments on password change, email change, logout
- DELETED status cannot transition to other statuses
- SUSPENDED users cannot login
- Email verification required for adult accounts (role != STUDENT_CHILD)

**Lifecycle:**
```
[CREATED] → [ACTIVE] → [SUSPENDED] → [DELETED]
              ↓            ↓
           [ACTIVE]    [DELETED]
```

**Aggregate Boundaries:**
- **INSIDE:** User identity, credentials, security settings
- **OUTSIDE:** Organization memberships, roles, profile data, learning data

**Transaction Boundaries:**
- All user state changes are atomic
- Password change + token version increment is single transaction
- Status transition + audit snapshot is single transaction

**Example Code:**
```java
public class User {
    public void changePassword(String newPasswordHash, Actor actor) {
        if (this.status != AccountStatus.ACTIVE) {
            throw new IllegalStateException("Cannot change password for non-active user");
        }
        this.passwordHash = new PasswordHash(newPasswordHash);
        this.tokenVersion = this.tokenVersion.increment();
        this.mustChangePassword = false;
        this.credentialHistory.add(CredentialHistoryEntry.now(actor));
    }
    
    public void suspend(Actor actor, String reason) {
        if (this.status == AccountStatus.DELETED) {
            throw new IllegalStateException("Cannot suspend deleted user");
        }
        this.status = AccountStatus.SUSPENDED;
        this.statusChangedAt = clock.now();
        this.statusChangedBy = actor.toSnapshot();
    }
    
    public void delete(Actor actor) {
        this.status = AccountStatus.DELETED;
        this.statusChangedAt = clock.now();
        this.statusChangedBy = actor.toSnapshot();
    }
}
```

---

## 2.2 Organization Aggregate (Organization Context)

**Aggregate Root:** `Organization`

**Fields:**
```java
public class Organization {
    private OrganizationId id;
    private OrganizationName name;
    private OrganizationType type;        // DISTRICT, SCHOOL
    private OrganizationId parentId;      // For hierarchy
    private OrganizationStatus status;    // ACTIVE, SUSPENDED, DELETED
    private OrganizationSettings settings;
    private LocalDateTime createdAt;
    private LocalDateTime statusChangedAt;
    private ActorSnapshot statusChangedBy;
    
    // Value objects
    private ContactInfo contactInfo;
    private Address address;
}
```

**Invariants:**
- OrganizationId globally unique
- Hierarchy is a tree (no cycles)
- DISTRICT organizations have no parent
- SCHOOL organizations must have parent (DISTRICT)
- Cannot delete organization with active members
- Cannot delete organization with active learning data
- Settings changes are audited

**Lifecycle:**
```
[CREATED] → [ACTIVE] → [SUSPENDED] → [DELETED]
              ↓            ↓
           [ACTIVE]    [DELETED]
```

**Aggregate Boundaries:**
- **INSIDE:** Organization data, hierarchy, settings
- **OUTSIDE:** Users, memberships, learning data, roles

**Transaction Boundaries:**
- Organization creation is single transaction
- Hierarchy change + validation is single transaction
- Status transition + audit is single transaction

**Example Code:**
```java
public class Organization {
    public void addChildOrganization(Organization child, Actor actor) {
        if (this.type != OrganizationType.DISTRICT) {
            throw new IllegalStateException("Only districts can have child organizations");
        }
        if (this.status != OrganizationStatus.ACTIVE) {
            throw new IllegalStateException("Cannot add child to non-active organization");
        }
        if (child.type != OrganizationType.SCHOOL) {
            throw new IllegalStateException("Child must be a school");
        }
        child.setParent(this.id, actor);
    }
    
    public void suspend(Actor actor, String reason) {
        if (this.status == OrganizationStatus.DELETED) {
            throw new IllegalStateException("Cannot suspend deleted organization");
        }
        if (hasActiveMembers()) {
            throw new IllegalStateException("Cannot suspend organization with active members");
        }
        this.status = OrganizationStatus.SUSPENDED;
        this.statusChangedAt = clock.now();
        this.statusChangedBy = actor.toSnapshot();
    }
}
```

---

## 2.3 Membership Aggregate (Membership Context)

**Aggregate Root:** `Membership`

**Fields:**
```java
public class Membership {
    private MembershipId id;
    private UserId userId;
    private OrganizationId organizationId;
    private RoleId roleId;
    private MembershipStatus status;      // ACTIVE, SUSPENDED, TERMINATED
    private LocalDateTime startDate;
    private LocalDateTime endDate;        // Optional for temporary memberships
    private LocalDateTime statusChangedAt;
    private ActorSnapshot statusChangedBy;
    
    // Value objects
    private List<PermissionGrant> permissionGrants;
    private List<Delegation> delegations;
}
```

**Invariants:**
- MembershipId globally unique
- User can have multiple memberships across organizations
- Role is scoped to membership (not user)
- Cannot have duplicate active memberships for same user-org pair
- Terminated memberships cannot be reactivated
- Delegated access always expires
- Permission checks are tenant-scoped

**Lifecycle:**
```
[CREATED] → [ACTIVE] → [SUSPENDED] → [TERMINATED]
              ↓            ↓
           [ACTIVE]    [TERMINATED]
```

**Aggregate Boundaries:**
- **INSIDE:** User-org relationship, role assignment, permissions
- **OUTSIDE:** User identity, organization data, learning data

**Transaction Boundaries:**
- Membership creation is single transaction
- Role assignment + permission sync is single transaction
- Status transition + audit is single transaction

**Example Code:**
```java
public class Membership {
    public void assignRole(RoleId newRoleId, Actor actor) {
        if (this.status != MembershipStatus.ACTIVE) {
            throw new IllegalStateException("Cannot assign role to non-active membership");
        }
        this.roleId = newRoleId;
        this.syncPermissions(newRoleId);
        this.statusChangedAt = clock.now();
        this.statusChangedBy = actor.toSnapshot();
    }
    
    public void grantPermission(Permission permission, Actor actor) {
        if (this.status != MembershipStatus.ACTIVE) {
            throw new IllegalStateException("Cannot grant permission to non-active membership");
        }
        if (this.permissionGrants.contains(permission)) {
            return; // Idempotent
        }
        this.permissionGrants.add(PermissionGrant.now(permission, actor));
    }
    
    public boolean hasPermission(Permission permission, OrganizationId contextOrgId) {
        if (this.status != MembershipStatus.ACTIVE) {
            return false;
        }
        if (!this.organizationId.equals(contextOrgId)) {
            return false; // Tenant isolation
        }
        return this.permissionGrants.stream()
            .anyMatch(grant -> grant.permission().equals(permission) && grant.isValid());
    }
}
```

---

## 2.4 Invitation Aggregate (Onboarding Context)

**Aggregate Root:** `Invitation`

**Fields:**
```java
public class Invitation {
    private InvitationId id;
    private OrganizationId organizationId;
    private RoleId roleId;
    private Email email;
    private InvitationToken token;
    private InvitationStatus status;     // PENDING, ACCEPTED, REJECTED, EXPIRED, REVOKED
    private LocalDateTime expiresAt;
    private LocalDateTime createdAt;
    private LocalDateTime statusChangedAt;
    private ActorSnapshot createdBy;
    private ActorSnapshot statusChangedBy;
    
    // Value objects
    private UserId acceptedUserId;       // Set when accepted
}
```

**Invariants:**
- InvitationId globally unique
- Invitation tokens are cryptographically secure (UUID v4 + signature)
- Invitations expire (configurable TTL, default 7 days)
- Single-use invitations (consumed on acceptance)
- Cannot accept expired invitation
- Cannot accept revoked invitation
- Cannot accept invitation for non-existent organization

**Lifecycle:**
```
[CREATED] → [PENDING] → [ACCEPTED]
              ↓           ↓
           [EXPIRED]  [REJECTED]
              ↓
           [REVOKED]
```

**Aggregate Boundaries:**
- **INSIDE:** Invitation data, token, status
- **OUTSIDE:** User identity, membership, organization data

**Transaction Boundaries:**
- Invitation creation is single transaction
- Invitation acceptance + user creation + membership creation is saga
- Invitation revocation is single transaction

**Example Code:**
```java
public class Invitation {
    public static Invitation create(OrganizationId orgId, RoleId roleId, 
                                     Email email, Actor actor, Clock clock) {
        return new Invitation(
            InvitationId.generate(),
            orgId,
            roleId,
            email,
            InvitationToken.generate(),
            InvitationStatus.PENDING,
            clock.now().plusDays(7), // 7-day TTL
            clock.now(),
            actor.toSnapshot()
        );
    }
    
    public void accept(UserId userId, Actor actor, Clock clock) {
        if (this.status != InvitationStatus.PENDING) {
            throw new IllegalStateException("Invitation is not pending");
        }
        if (clock.now().isAfter(this.expiresAt)) {
            this.status = InvitationStatus.EXPIRED;
            throw new IllegalStateException("Invitation has expired");
        }
        this.status = InvitationStatus.ACCEPTED;
        this.acceptedUserId = userId;
        this.statusChangedAt = clock.now();
        this.statusChangedBy = actor.toSnapshot();
    }
    
    public void revoke(Actor actor, Clock clock) {
        if (this.status == InvitationStatus.ACCEPTED) {
            throw new IllegalStateException("Cannot revoke accepted invitation");
        }
        this.status = InvitationStatus.REVOKED;
        this.statusChangedAt = clock.now();
        this.statusChangedBy = actor.toSnapshot();
    }
}
```

---

## 2.5 ParentStudentRelationship Aggregate (Learning Context)

**Aggregate Root:** `ParentStudentRelationship`

**Fields:**
```java
public class ParentStudentRelationship {
    private RelationshipId id;
    private UserId parentId;
    private UserId studentId;
    private OrganizationId organizationId;
    private RelationshipStatus status;   // ACTIVE, INACTIVE
    private RelationshipType type;       // PRIMARY, SECONDARY
    private LocalDateTime createdAt;
    private LocalDateTime statusChangedAt;
    private ActorSnapshot createdBy;
    private ActorSnapshot statusChangedBy;
}
```

**Invariants:**
- RelationshipId globally unique
- Parent and student must be different users
- Both users must have active memberships in the organization
- Parent must have PARENT role in the organization
- Student must have STUDENT role in the organization
- A parent can be linked to multiple students
- A student can have multiple parents (e.g., both parents)
- Relationships are organization-scoped

**Lifecycle:**
```
[CREATED] → [ACTIVE] → [INACTIVE]
              ↓
           [ACTIVE]
```

**Aggregate Boundaries:**
- **INSIDE:** Parent-student relationship, status
- **OUTSIDE:** User identities, membership data, learning data

**Transaction Boundaries:**
- Relationship creation is single transaction
- Status change + audit is single transaction

**Example Code:**
```java
public class ParentStudentRelationship {
    public static ParentStudentRelationship create(UserId parentId, UserId studentId,
                                                    OrganizationId orgId, RelationshipType type,
                                                    Actor actor, Clock clock) {
        return new ParentStudentRelationship(
            RelationshipId.generate(),
            parentId,
            studentId,
            orgId,
            RelationshipStatus.ACTIVE,
            type,
            clock.now(),
            actor.toSnapshot()
        );
    }
    
    public void deactivate(Actor actor, Clock clock) {
        if (this.status != RelationshipStatus.ACTIVE) {
            throw new IllegalStateException("Relationship is not active");
        }
        this.status = RelationshipStatus.INACTIVE;
        this.statusChangedAt = clock.now();
        this.statusChangedBy = actor.toSnapshot();
    }
}
```

---

## 2.6 TeacherAssignment Aggregate (Learning Context)

**Aggregate Root:** `TeacherAssignment`

**Fields:**
```java
public class TeacherAssignment {
    private AssignmentId id;
    private UserId teacherId;
    private CourseId courseId;
    private OrganizationId organizationId;
    private AssignmentStatus status;    // ACTIVE, INACTIVE
    private LocalDateTime startDate;
    private LocalDateTime endDate;
    private LocalDateTime createdAt;
    private LocalDateTime statusChangedAt;
    private ActorSnapshot createdBy;
    private ActorSnapshot statusChangedBy;
}
```

**Invariants:**
- AssignmentId globally unique
- Teacher must have TEACHER role in the organization
- Course must belong to the organization
- Teacher can be assigned to multiple courses
- Course can have multiple teachers
- Assignments are organization-scoped
- Cannot delete assignment with active grades

**Lifecycle:**
```
[CREATED] → [ACTIVE] → [INACTIVE]
              ↓
           [ACTIVE]
```

**Aggregate Boundaries:**
- **INSIDE:** Teacher-course assignment, status
- **OUTSIDE:** User identities, course data, membership data

**Transaction Boundaries:**
- Assignment creation is single transaction
- Status change + audit is single transaction

**Example Code:**
```java
public class TeacherAssignment {
    public static TeacherAssignment create(UserId teacherId, CourseId courseId,
                                            OrganizationId orgId, Actor actor, Clock clock) {
        return new TeacherAssignment(
            AssignmentId.generate(),
            teacherId,
            courseId,
            orgId,
            AssignmentStatus.ACTIVE,
            clock.now(),
            null, // No end date
            clock.now(),
            actor.toSnapshot()
        );
    }
    
    public void deactivate(Actor actor, Clock clock) {
        if (this.status != AssignmentStatus.ACTIVE) {
            throw new IllegalStateException("Assignment is not active");
        }
        this.status = AssignmentStatus.INACTIVE;
        this.endDate = clock.now();
        this.statusChangedAt = clock.now();
        this.statusChangedBy = actor.toSnapshot();
    }
}
```

---

## 2.7 AuditLog Aggregate (All Contexts)

**Aggregate Root:** `AuditLog`

**Fields:**
```java
public class AuditLog {
    private AuditLogId id;
    private String context;              // IDENTITY, ORGANIZATION, MEMBERSHIP, etc.
    private String entityType;           // User, Organization, Membership, etc.
    private String entityId;
    private String action;               // CREATED, UPDATED, DELETED, etc.
    private ActorSnapshot actor;
    private Map<String, Object> changes; // Field-level changes
    private String reason;
    private LocalDateTime timestamp;
}
```

**Invariants:**
- AuditLogId globally unique
- Audit logs are immutable (append-only)
- All state changes must be audited
- Audit logs are retained per compliance policy
- Sensitive operations require detailed audit trail

**Lifecycle:**
```
[CREATED] (immutable)
```

**Aggregate Boundaries:**
- **INSIDE:** Audit entry
- **OUTSIDE:** N/A (read-only reference)

**Transaction Boundaries:**
- Audit log creation is part of the same transaction as the audited action
- Audit log failure should not fail the audited action (best-effort)

---

# 3. MULTI-TENANCY MODEL

## 3.1 Tenant Isolation Strategy

**Isolation Level:** Row-level security with organization-scoped data

**Tenant Hierarchy:**
```
District (Root Tenant)
├── School A (Child Tenant)
├── School B (Child Tenant)
└── School C (Child Tenant)
```

**Data Isolation Rules:**

1. **Organization-Scoped Tables:**
   - All tables in Learning Context have `organization_id` column
   - All queries filter by `organization_id`
   - Foreign keys reference `organizations.id`

2. **Identity-Scoped Tables:**
   - Identity Context tables have NO `organization_id`
   - Users are platform-global
   - Memberships link users to organizations

3. **Membership-Scoped Tables:**
   - Membership Context tables have `organization_id` column
   - Roles and permissions are organization-scoped

**Database Schema Pattern:**
```sql
-- Learning Context tables
CREATE TABLE courses (
    id BIGSERIAL PRIMARY KEY,
    organization_id BIGINT NOT NULL REFERENCES organizations(id),
    name VARCHAR(255) NOT NULL,
    -- ... other fields
    CONSTRAINT fk_course_organization FOREIGN KEY (organization_id) REFERENCES organizations(id)
);

CREATE INDEX idx_courses_organization ON courses(organization_id);

-- Membership Context tables
CREATE TABLE memberships (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    organization_id BIGINT NOT NULL REFERENCES organizations(id),
    role_id BIGINT NOT NULL REFERENCES roles(id),
    -- ... other fields
    CONSTRAINT uq_user_org UNIQUE (user_id, organization_id),
    CONSTRAINT fk_membership_user FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT fk_membership_organization FOREIGN KEY (organization_id) REFERENCES organizations(id)
);

CREATE INDEX idx_memberships_user ON memberships(user_id);
CREATE INDEX idx_memberships_organization ON memberships(organization_id);
```

## 3.2 Organization Hierarchy Model

**Hierarchy Rules:**
- Districts are root tenants (no parent)
- Schools are child tenants (parent = district)
- Hierarchy is a tree (no cycles)
- Hierarchy depth is limited to 2 levels (district → school)

**Cross-Organization Memberships:**
- Users can have memberships in multiple organizations
- Teachers can be shared across schools in same district
- Parents can have children in different schools
- Each membership is independent with its own role

**Example:**
```java
// Teacher shared across 3 schools in same district
Membership membership1 = membershipService.createMembership(
    teacherUserId,
    schoolAId,
    teacherRoleId,
    actor
);

Membership membership2 = membershipService.createMembership(
    teacherUserId,
    schoolBId,
    teacherRoleId,
    actor
);

Membership membership3 = membershipService.createMembership(
    teacherUserId,
    schoolCId,
    teacherRoleId,
    actor
);
```

## 3.3 Tenant-Aware Authorization

**Authorization Flow:**
```
1. User authenticates (Identity Context)
2. JWT contains: userId, activeMembershipId, organizationId
3. Request includes: organizationId (from JWT or request body)
4. Authorization check:
   - Validate user has active membership in organizationId
   - Validate membership has required permission
   - Validate membership is not suspended/terminated
5. Data query:
   - Filter all data by organizationId
   - Prevent cross-tenant data access
```

**JWT Structure:**
```json
{
  "sub": "user_123",
  "userId": "123",
  "activeMembershipId": "456",
  "organizationId": "789",
  "tokenVersion": 5,
  "iat": 1716386400,
  "exp": 1716472800
}
```

**Authorization Check Example:**
```java
@PreAuthorize("@authorizationService.hasPermission(#organizationId, 'course:read')")
public Course getCourse(Long organizationId, Long courseId) {
    // Authorization service checks:
    // 1. User has active membership in organizationId
    // 2. Membership has 'course:read' permission
    // 3. Membership is not suspended/terminated
    
    return courseRepository.findByIdAndOrganizationId(courseId, organizationId);
}
```

## 3.4 Cross-Tenant Leak Prevention

**Database-Level Protection:**
```sql
-- Row-level security policy (PostgreSQL)
CREATE POLICY organization_isolation_policy ON courses
    FOR ALL
    TO application_user
    USING (organization_id = current_setting('app.current_organization_id')::BIGINT);

-- Application sets organization_id per request
SET app.current_organization_id = '789';
```

**Application-Level Protection:**
```java
@Repository
public class CourseRepository {
    
    @Query("SELECT c FROM Course c WHERE c.organizationId = :organizationId")
    List<Course> findByOrganizationId(@Param("organizationId") Long organizationId);
    
    // NEVER query without organization filter
    // List<Course> findAll(); // FORBIDDEN
}
```

**Service-Level Protection:**
```java
@Service
public class CourseService {
    
    public Course getCourse(Long organizationId, Long courseId) {
        // Validate organizationId matches JWT
        if (!organizationId.equals(currentUserService.getOrganizationId())) {
            throw new AccessDeniedException("Organization mismatch");
        }
        
        return courseRepository.findByIdAndOrganizationId(courseId, organizationId);
    }
}
```

---

# 4. MEMBERSHIP & RBAC MODEL

## 4.1 Role Architecture

**Role Definition:**
```java
public class Role {
    private RoleId id;
    private OrganizationId organizationId;
    private RoleName name;               // ADMIN, TEACHER, PARENT, STUDENT
    private RoleScope scope;             // ORGANIZATION, SCHOOL, CLASS
    private Set<Permission> permissions;
    private boolean isSystemRole;        // Predefined roles
    private LocalDateTime createdAt;
    private ActorSnapshot createdBy;
}
```

**Role Hierarchy:**
```
Platform Admin (System Role)
├── District Admin (Organization Role)
│   ├── School Admin (Organization Role)
│   │   ├── Teacher (Organization Role)
│   │   └── Parent (Organization Role)
│   └── Teacher (Organization Role)
└── System Admin (System Role)
```

**Predefined Roles:**
- `PLATFORM_ADMIN` - Platform-wide administration (system role)
- `DISTRICT_ADMIN` - District-level administration (organization role)
- `SCHOOL_ADMIN` - School-level administration (organization role)
- `TEACHER` - Teacher in organization (organization role)
- `PARENT` - Parent in organization (organization role)
- `STUDENT` - Student in organization (organization role)
- `STUDENT_CHILD` - Child student without email (organization role)

**Why Role MUST NOT Live Inside User:**
1. **Multi-tenancy:** User can have different roles in different organizations
2. **Separation of concerns:** Identity vs. authorization
3. **Flexibility:** Easy to add/remove roles without touching user aggregate
4. **Auditability:** Role changes are audited in membership context
5. **Scalability:** Role assignments can be cached independently

## 4.2 Permission Architecture

**Permission Definition:**
```java
public class Permission {
    private PermissionId id;
    private String resource;             // course, grade, student, etc.
    private String action;               // read, write, delete, etc.
    private String scope;                // organization, school, class, own
}
```

**Permission Format:** `resource:action:scope`

**Examples:**
- `course:read:organization` - Read any course in organization
- `course:write:own` - Write only own courses
- `grade:read:class` - Read grades in own classes
- `student:read:own` - Read only own children (for parents)
- `user:manage:organization` - Manage users in organization

**Permission Assignment:**
```java
public class Role {
    private Set<Permission> permissions;
    
    public void addPermission(Permission permission) {
        this.permissions.add(permission);
    }
    
    public boolean hasPermission(String resource, String action, String scope) {
        return this.permissions.stream()
            .anyMatch(p -> p.matches(resource, action, scope));
    }
}
```

## 4.3 Resource-Level Authorization

**Authorization Check Flow:**
```
1. Extract userId, organizationId from JWT
2. Load membership for userId in organizationId
3. Check membership status (must be ACTIVE)
4. Load role for membership
5. Check role has required permission
6. Check permission scope matches resource ownership
```

**Implementation:**
```java
@Service
public class AuthorizationService {
    
    public boolean hasPermission(Long userId, Long organizationId, 
                                  String permission, Long resourceId) {
        Membership membership = membershipRepository
            .findByUserIdAndOrganizationId(userId, organizationId)
            .orElseThrow(() -> new AccessDeniedException("No membership"));
        
        if (membership.getStatus() != MembershipStatus.ACTIVE) {
            return false;
        }
        
        Role role = roleRepository.findById(membership.getRoleId())
            .orElseThrow(() -> new IllegalStateException("Role not found"));
        
        if (!role.hasPermission(permission)) {
            return false;
        }
        
        // Check scope
        return checkScope(role, permission, resourceId, userId);
    }
    
    private boolean checkScope(Role role, String permission, 
                                Long resourceId, Long userId) {
        Permission perm = role.getPermission(permission);
        if (perm.getScope().equals("organization")) {
            return true; // Can access any resource in organization
        }
        if (perm.getScope().equals("own")) {
            return isResourceOwnedByUser(resourceId, userId);
        }
        if (perm.getScope().equals("class")) {
            return isResourceInUserClass(resourceId, userId);
        }
        return false;
    }
}
```

## 4.4 Membership Lifecycle

**Lifecycle States:**
```
[CREATED] → [ACTIVE] → [SUSPENDED] → [TERMINATED]
              ↓            ↓
           [ACTIVE]    [TERMINATED]
```

**State Transitions:**
- `CREATED → ACTIVE`: Automatic on creation
- `ACTIVE → SUSPENDED`: Admin action (reversible)
- `SUSPENDED → ACTIVE`: Admin action (reversible)
- `ACTIVE → TERMINATED`: User leaves or admin action (irreversible)
- `SUSPENDED → TERMINATED`: Admin action (irreversible)

**Transition Rules:**
- Cannot terminate membership with active enrollments
- Cannot suspend membership with active enrollments (unless forced)
- Terminated memberships cannot be reactivated (create new)
- All transitions are audited

## 4.5 Temporary Permissions

**Delegated Access Model:**
```java
public class DelegatedAccess {
    private DelegationId id;
    private MembershipId fromMembershipId;
    private MembershipId toMembershipId;
    private Set<Permission> permissions;
    private LocalDateTime expiresAt;
    private LocalDateTime createdAt;
    private ActorSnapshot createdBy;
}
```

**Use Cases:**
- Teacher temporarily grants grade access to substitute teacher
- Parent temporarily grants access to tutor
- Admin temporarily delegates admin duties

**Implementation:**
```java
public class Membership {
    public void delegateAccess(Membership toMembership, 
                                Set<Permission> permissions,
                                Duration duration,
                                Actor actor) {
        DelegatedAccess delegation = DelegatedAccess.create(
            this.id,
            toMembership.getId(),
            permissions,
            clock.now().plus(duration),
            actor
        );
        this.delegations.add(delegation);
    }
    
    public boolean hasDelegatedPermission(Permission permission) {
        return this.delegations.stream()
            .anyMatch(d -> d.isValid() && d.getPermissions().contains(permission));
    }
}
```

## 4.6 Organization-Scoped Roles

**Role Scoping:**
- Roles are defined per organization
- Same role name can have different permissions in different organizations
- District can define custom roles for its schools

**Example:**
```java
// District defines custom role
Role districtTeacherRole = Role.create(
    districtId,
    "TEACHER_ADVANCED",
    Set.of(
        new Permission("course", "read", "organization"),
        new Permission("course", "write", "own"),
        new Permission("grade", "read", "class"),
        new Permission("grade", "write", "own")
    )
);

// School inherits and extends
Role schoolTeacherRole = Role.create(
    schoolId,
    "TEACHER",
    Set.of(
        new Permission("course", "read", "organization"),
        new Permission("course", "write", "own"),
        new Permission("grade", "read", "class"),
        new Permission("grade", "write", "own")
    )
);
```

---

# 5. ONBOARDING & INVITATION ARCHITECTURE

## 5.1 Invitation Aggregate

**Invitation States:**
```
[CREATED] → [PENDING] → [ACCEPTED]
              ↓           ↓
           [EXPIRED]  [REJECTED]
              ↓
           [REVOKED]
```

**Invitation Fields:**
```java
public class Invitation {
    private InvitationId id;
    private OrganizationId organizationId;
    private RoleId roleId;
    private Email email;
    private InvitationToken token;
    private InvitationStatus status;
    private LocalDateTime expiresAt;
    private LocalDateTime createdAt;
    private ActorSnapshot createdBy;
    private UserId acceptedUserId;
}
```

**Invitation Token:**
```java
public class InvitationToken {
    private String value;  // UUID v4 + HMAC signature
    private LocalDateTime createdAt;
    
    public static InvitationToken generate() {
        String uuid = UUID.randomUUID().toString();
        String signature = hmacSha256(uuid, secretKey);
        return new InvitationToken(uuid + ":" + signature);
    }
    
    public boolean isValid() {
        String[] parts = value.split(":");
        if (parts.length != 2) return false;
        String uuid = parts[0];
        String signature = parts[1];
        String expectedSignature = hmacSha256(uuid, secretKey);
        return signature.equals(expectedSignature);
    }
}
```

## 5.2 Onboarding Workflows

**Workflow Types:**
1. **Student Onboarding:**
   - Invitation acceptance
   - Account creation
   - Profile setup
   - Quiz completion (skill assessment)
   - Course enrollment

2. **Teacher Onboarding:**
   - Invitation acceptance
   - Account creation
   - Profile setup
   - Course assignment
   - Training completion

3. **Parent Onboarding:**
   - Invitation acceptance
   - Account creation
   - Profile setup
   - Student linking
   - Consent forms

4. **Admin Onboarding:**
   - Invitation acceptance
   - Account creation
   - Profile setup
   - Policy review
   - Admin training

**Workflow State Machine:**
```java
public class OnboardingWorkflow {
    private OnboardingId id;
    private UserId userId;
    private MembershipId membershipId;
    private OnboardingType type;
    private OnboardingState state;
    private LocalDateTime startedAt;
    private LocalDateTime completedAt;
    private List<OnboardingStep> steps;
    
    public enum OnboardingState {
        STARTED,
        ACCOUNT_CREATED,
        PROFILE_SETUP,
        QUIZ_COMPLETED,      // For students
        COURSES_ASSIGNED,    // For teachers
        STUDENTS_LINKED,     // For parents
        POLICY_REVIEWED,     // For admins
        COMPLETED
    }
    
    public void advanceTo(OnboardingState newState) {
        if (!isValidTransition(this.state, newState)) {
            throw new IllegalStateException("Invalid state transition");
        }
        this.state = newState;
        if (newState == OnboardingState.COMPLETED) {
            this.completedAt = clock.now();
        }
    }
    
    private boolean isValidTransition(OnboardingState from, OnboardingState to) {
        return switch (from) {
            case STARTED -> to == OnboardingState.ACCOUNT_CREATED;
            case ACCOUNT_CREATED -> to == OnboardingState.PROFILE_SETUP;
            case PROFILE_SETUP -> switch (this.type) {
                case STUDENT -> to == OnboardingState.QUIZ_COMPLETED;
                case TEACHER -> to == OnboardingState.COURSES_ASSIGNED;
                case PARENT -> to == OnboardingState.STUDENTS_LINKED;
                case ADMIN -> to == OnboardingState.POLICY_REVIEWED;
            };
            case QUIZ_COMPLETED -> to == OnboardingState.COMPLETED;
            case COURSES_ASSIGNED -> to == OnboardingState.COMPLETED;
            case STUDENTS_LINKED -> to == OnboardingState.COMPLETED;
            case POLICY_REVIEWED -> to == OnboardingState.COMPLETED;
            case COMPLETED -> false; // Terminal state
        };
    }
}
```

## 5.3 Invitation Acceptance Flow

**Saga Pattern:**
```
1. User clicks invitation link
2. Validate invitation (PENDING, not expired, not revoked)
3. Create user account (Identity Context)
4. Create membership (Membership Context)
5. Start onboarding workflow (Onboarding Context)
6. Mark invitation as ACCEPTED
7. Send welcome email
```

**Implementation:**
```java
@Service
public class InvitationAcceptanceService {
    
    @Transactional
    public OnboardingResult acceptInvitation(String token, 
                                               UserRegistrationData userData,
                                               Actor actor) {
        // Step 1: Validate invitation
        Invitation invitation = invitationRepository.findByToken(token)
            .orElseThrow(() -> new NotFoundException("Invitation not found"));
        
        invitation.validateAcceptable(clock);
        
        // Step 2: Create user (Identity Context)
        User user = identityService.createUser(userData, actor);
        
        // Step 3: Create membership (Membership Context)
        Membership membership = membershipService.createMembership(
            user.getId(),
            invitation.getOrganizationId(),
            invitation.getRoleId(),
            actor
        );
        
        // Step 4: Start onboarding (Onboarding Context)
        OnboardingWorkflow workflow = onboardingService.startWorkflow(
            user.getId(),
            membership.getId(),
            determineOnboardingType(invitation.getRoleId()),
            actor
        );
        
        // Step 5: Mark invitation as accepted
        invitation.accept(user.getId(), actor, clock);
        
        // Step 6: Publish event (async email)
        eventPublisher.publish(new InvitationAcceptedEvent(
            invitation.getId(),
            user.getId(),
            membership.getId(),
            clock.now()
        ));
        
        return new OnboardingResult(user.getId(), workflow.getId());
    }
}
```

## 5.4 Onboarding Orchestration

**Orchestrator Pattern:**
```java
@Service
public class OnboardingOrchestrator {
    
    @EventListener
    public void handleMembershipCreated(MembershipCreatedEvent event) {
        // Start onboarding workflow based on role
        Role role = roleRepository.findById(event.getRoleId());
        OnboardingType type = mapRoleToOnboardingType(role.getName());
        
        OnboardingWorkflow workflow = onboardingService.startWorkflow(
            event.getUserId(),
            event.getMembershipId(),
            type,
            Actor.system()
        );
        
        // Trigger first step
        triggerNextStep(workflow);
    }
    
    @EventListener
    public void handleOnboardingStepCompleted(OnboardingStepCompletedEvent event) {
        OnboardingWorkflow workflow = onboardingRepository.findById(event.getOnboardingId());
        workflow.advanceTo(determineNextState(workflow, event.getStepId()));
        
        if (workflow.getState() == OnboardingState.COMPLETED) {
            eventPublisher.publish(new OnboardingCompletedEvent(workflow.getId()));
        } else {
            triggerNextStep(workflow);
        }
    }
    
    private void triggerNextStep(OnboardingWorkflow workflow) {
        switch (workflow.getState()) {
            case ACCOUNT_CREATED -> sendProfileSetupLink(workflow);
            case PROFILE_SETUP -> {
                if (workflow.getType() == OnboardingType.STUDENT) {
                    startQuiz(workflow);
                } else if (workflow.getType() == OnboardingType.TEACHER) {
                    assignCourses(workflow);
                }
            }
            case QUIZ_COMPLETED -> enrollInCourses(workflow);
            case COURSES_ASSIGNED -> completeOnboarding(workflow);
        }
    }
}
```

## 5.5 Replay Protection

**Idempotency Keys:**
```java
public class InvitationAcceptanceRequest {
    private String token;
    private UserRegistrationData userData;
    private String idempotencyKey;  // UUID from client
    
    public void validateIdempotency(InvitationAcceptanceRepository repository) {
        if (repository.existsByIdempotencyKey(this.idempotencyKey)) {
            throw new DuplicateRequestException("Request already processed");
        }
    }
}
```

**Implementation:**
```java
@Service
public class InvitationAcceptanceService {
    
    @Transactional
    public OnboardingResult acceptInvitation(InvitationAcceptanceRequest request, Actor actor) {
        // Check idempotency
        request.validateIdempotency(acceptanceRepository);
        
        // Process invitation
        OnboardingResult result = processInvitation(request.getToken(), 
                                                      request.getUserData(), 
                                                      actor);
        
        // Store idempotency record
        acceptanceRepository.save(new InvitationAcceptanceRecord(
            request.getIdempotencyKey(),
            result,
            clock.now()
        ));
        
        return result;
    }
}
```

## 5.6 Invitation Revocation

**Revocation Flow:**
```java
@Service
public class InvitationService {
    
    @Transactional
    public void revokeInvitation(InvitationId invitationId, Actor actor) {
        Invitation invitation = invitationRepository.findById(invitationId)
            .orElseThrow(() -> new NotFoundException("Invitation not found"));
        
        invitation.revoke(actor, clock);
        
        eventPublisher.publish(new InvitationRevokedEvent(
            invitationId,
            actor.getUserId(),
            clock.now()
        ));
    }
}
```

## 5.7 Expiration Strategy

**Expiration Handling:**
```java
@Scheduled(fixedRate = 3600000) // Every hour
public void expireInvitations() {
    List<Invitation> expiredInvitations = invitationRepository
        .findByStatusAndExpiresAtBefore(InvitationStatus.PENDING, clock.now());
    
    expiredInvitations.forEach(invitation -> {
        invitation.expire(clock);
        eventPublisher.publish(new InvitationExpiredEvent(
            invitation.getId(),
            clock.now()
        ));
    });
}
```

## 5.8 Email Verification Flow

**Email Verification Aggregate:**
```java
public class EmailVerification {
    private VerificationId id;
    private UserId userId;
    private Email email;
    private VerificationToken token;
    private VerificationStatus status;
    private LocalDateTime expiresAt;
    private LocalDateTime createdAt;
}
```

**Flow:**
```
1. User registers with email
2. Create EmailVerification record
3. Send verification email with token
4. User clicks verification link
5. Validate token (not expired, not used)
6. Mark user email as verified
7. Mark EmailVerification as USED
```

---

[CONTINUED IN PART 2 - EVENT ARCHITECTURE, SECURITY, API, PACKAGE STRUCTURE, MIGRATION, RISKS, FINAL STATE]
