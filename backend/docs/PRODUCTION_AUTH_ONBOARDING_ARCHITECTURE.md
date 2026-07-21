# Production-Grade Authentication & Onboarding Architecture

## Executive Summary

Complete architectural redesign transitioning from role-driven monolithic auth controller to bounded context-based, invitation-first architecture with proper separation of concerns.

---

## 1. TARGET CONTROLLER ARCHITECTURE

### 1.1 Controller Taxonomy

```
IDENTITY CONTEXT (identity package)
├── IdentityController
│   ├── POST   /api/v1/identity/login
│   ├── POST   /api/v1/identity/logout
│   ├── POST   /api/v1/identity/refresh
│   ├── POST   /api/v1/identity/register/student (public)
│   ├── POST   /api/v1/identity/verify-email
│   ├── POST   /api/v1/identity/resend-verification
│   ├── POST   /api/v1/identity/password/reset/request
│   ├── POST   /api/v1/identity/password/reset/confirm
│   ├── POST   /api/v1/identity/password/change
│   └── GET    /api/v1/identity/me (authenticated)

ONBOARDING CONTEXT (onboarding package)
├── InvitationController
│   ├── POST   /api/v1/onboarding/invitations (admin)
│   ├── GET    /api/v1/onboarding/invitations (admin)
│   ├── GET    /api/v1/onboarding/invitations/{token} (public)
│   ├── POST   /api/v1/onboarding/invitations/{token}/accept (public)
│   ├── POST   /api/v1/onboarding/invitations/{token}/decline (public)
│   └── DELETE /api/v1/onboarding/invitations/{id} (admin)
│
├── OnboardingController
│   ├── POST   /api/v1/onboarding/complete-profile (authenticated)
│   ├── POST   /api/v1/onboarding/activate-account (authenticated)
│   └── GET    /api/v1/onboarding/status (authenticated)

ORGANIZATION CONTEXT (organization package)
├── OrganizationController
│   ├── POST   /api/v1/organizations (admin)
│   ├── GET    /api/v1/organizations (admin)
│   ├── GET    /api/v1/organizations/{id} (admin)
│   ├── PUT    /api/v1/organizations/{id} (admin)
│   └── DELETE /api/v1/organizations/{id} (admin)
│
├── MembershipController
│   ├── POST   /api/v1/organizations/{orgId}/members (admin)
│   ├── GET    /api/v1/organizations/{orgId}/members (admin)
│   ├── PUT    /api/v1/organizations/{orgId}/members/{userId} (admin)
│   ├── DELETE /api/v1/organizations/{orgId}/members/{userId} (admin)
│   └── GET    /api/v1/organizations/{orgId}/members/me (authenticated)

ADMINISTRATION CONTEXT (administration package)
├── AdminUserController
│   ├── GET    /api/v1/admin/users (admin)
│   ├── GET    /api/v1/admin/users/{id} (admin)
│   ├── PUT    /api/v1/admin/users/{id}/status (admin)
│   ├── PUT    /api/v1/admin/users/{id}/role (admin)
│   ├── DELETE /api/v1/admin/users/{id} (admin)
│   └── POST   /api/v1/admin/users/{id}/password/reset (admin)
```

### 1.2 Security Boundaries

| Endpoint | Access | Context | Purpose |
|----------|--------|---------|---------|
| `/api/v1/identity/login` | Public | Identity | Authenticate existing users |
| `/api/v1/identity/register/student` | Public | Identity | Self-service student registration |
| `/api/v1/identity/verify-email` | Public | Identity | Email verification |
| `/api/v1/onboarding/invitations/{token}` | Public | Onboarding | Validate invitation token |
| `/api/v1/onboarding/invitations/{token}/accept` | Public | Onboarding | Accept invitation |
| `/api/v1/onboarding/invitations` | Admin | Onboarding | Create/manage invitations |
| `/api/v1/organizations` | Admin | Organization | Manage organizations |
| `/api/v1/organizations/{orgId}/members` | Admin | Organization | Manage memberships |

### 1.3 Forbidden Patterns

❌ **DO NOT:**
- Put onboarding logic in IdentityController
- Create role-specific registration endpoints (`/register/teacher`, `/register/parent`)
- Mix identity concerns with organization membership
- Allow role assignment from public API
- Store role inside User identity aggregate

✅ **DO:**
- Keep IdentityController focused on authentication only
- Use invitation-based onboarding for privileged roles
- Separate organization membership from identity
- Derive role from invitation, not request body
- Store role in Membership aggregate, not User

---

## 2. CORRECT API DESIGN

### 2.1 Public Student Registration

```java
// POST /api/v1/identity/register/student
public record StudentRegistrationCommand(
    @ValidUsername String username,
    @NotBlank @Size(min = 6, max = 100) String password,
    @NotBlank @Size(min = 2, max = 50) String displayName,
    @ValidEmailIfPresent String email,
    Integer gradeLevel,
    Gender gender,
    String avatarUrl
) {}

public record StudentRegistrationResponse(
    Long userId,
    String username,
    String displayName,
    AccountStatus status,
    String accessToken,
    String tokenType,
    Long expiresIn,
    boolean emailVerificationRequired
) {}
```

**Flow:**
1. User submits registration
2. Identity context creates User with status `PENDING_EMAIL_VERIFICATION` (if email provided) or `ACTIVE` (if no email)
3. If email provided, send verification email
4. Return JWT with limited scope (requires email verification to access protected resources)
5. User verifies email via `/api/v1/identity/verify-email`
6. Account transitions to `ACTIVE`

### 2.2 Invitation-Based Teacher/Parent Onboarding

```java
// POST /api/v1/onboarding/invitations (admin)
public record CreateInvitationCommand(
    @NotBlank String email,
    @NotNull InvitationType type,  // TEACHER, PARENT, ADMIN
    @NotNull Long organizationId,
    String message,
    LocalDateTime expiresAt
) {}

// POST /api/v1/onboarding/invitations/{token}/accept (public)
public record AcceptInvitationCommand(
    @NotBlank @Size(min = 6, max = 100) String password,
    @NotBlank @Size(min = 2, max = 50) String displayName,
    String avatarUrl
) {}

public record InvitationAcceptanceResponse(
    Long userId,
    String username,
    String displayName,
    String accessToken,
    String tokenType,
    Long expiresIn,
    Long organizationId,
    String organizationName,
    MembershipRole role
) {}
```

**Flow:**
1. Admin creates invitation with specific type (TEACHER/PARENT) and organization
2. System generates secure token, sends email with invitation link
3. Recipient validates token via GET `/api/v1/onboarding/invitations/{token}`
4. Recipient accepts invitation via POST with password and display name
5. System creates User (status `ACTIVE`), creates Membership with role from invitation
6. Invitation marked as `ACCEPTED`, returns JWT
7. User can immediately access organization resources

### 2.3 Email Verification

```java
// POST /api/v1/identity/verify-email
public record VerifyEmailCommand(@NotBlank String token) {}

// POST /api/v1/identity/resend-verification (authenticated)
public record ResendVerificationCommand() {}
```

### 2.4 Password Reset

```java
// POST /api/v1/identity/password/reset/request
public record PasswordResetRequestCommand(@NotBlank @Email String email) {}

// POST /api/v1/identity/password/reset/confirm
public record PasswordResetConfirmCommand(
    @NotBlank String token,
    @NotBlank @Size(min = 6, max = 100) String newPassword
) {}
```

---

## 3. BOUNDED CONTEXT SPLIT

### 3.1 Identity Context

**Package:** `ru.ildar.schoolpoint.identity`

**Ownership:**
- User authentication (login, logout, token refresh)
- User identity management (registration, profile)
- Email verification
- Password management (change, reset)
- Account lifecycle states (ACTIVE, SUSPENDED, ARCHIVED)

**Responsibilities:**
✅ Authenticate users
✅ Manage user credentials
✅ Handle email verification
✅ Manage password lifecycle
✅ Enforce account status
✅ Issue JWT tokens

**Forbidden Responsibilities:**
❌ Know about organizations
❌ Know about roles/memberships
❌ Handle onboarding flows
❌ Create invitations
❌ Manage organization membership
❌ Know about business workflows

**Entities:**
- `User` (identity aggregate root)
- `EmailVerificationToken`
- `PasswordResetToken`
- `RefreshToken`

### 3.2 Onboarding Context

**Package:** `ru.ildar.schoolpoint.onboarding`

**Ownership:**
- Invitation lifecycle
- Invitation acceptance/decline
- Profile completion
- Account activation
- Onboarding orchestration

**Responsibilities:**
✅ Create invitations
✅ Validate invitation tokens
✅ Handle invitation acceptance
✅ Orchestrate user creation via invitation
✅ Manage invitation expiration
✅ Track onboarding progress

**Forbidden Responsibilities:**
❌ Authenticate users
❌ Manage user credentials directly
❌ Know about organization business logic
❌ Manage ongoing membership

**Entities:**
- `Invitation` (aggregate root)
- `OnboardingProfile`

### 3.3 Organization Context

**Package:** `ru.ildar.schoolpoint.organization`

**Ownership:**
- Organization management
- Membership management
- Role assignment within organization
- Organization-scoped authorization

**Responsibilities:**
✅ Create/modify organizations
✅ Manage organization memberships
✅ Assign organization roles
✅ Enforce organization boundaries
✅ Handle tenant isolation

**Forbidden Responsibilities:**
❌ Authenticate users
❌ Manage user identity
❌ Handle invitations (delegated to onboarding)
❌ Know about authentication flows

**Entities:**
- `Organization` (aggregate root)
- `Membership` (aggregate root)
- `OrganizationRole`

### 3.4 Administration Context

**Package:** `ru.ildar.schoolpoint.administration`

**Ownership:**
- System-wide user management
- System administration
- Audit logging
- System configuration

**Responsibilities:**
✅ Admin user management
✅ System-wide user status changes
✅ Audit trail
✅ System configuration
✅ Emergency operations

**Forbidden Responsibilities:**
❌ Business logic
❌ Organization-specific operations
❌ Authentication flows

---

## 4. INVITATION ARCHITECTURE

### 4.1 Invitation Aggregate

```java
@Entity
@Table(name = "invitations")
public class Invitation extends BaseEntity {
    
    @Column(nullable = false, length = 255)
    private String email;
    
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InvitationType type;
    
    @Column(nullable = false)
    private Long organizationId;
    
    @Column(nullable = false, unique = true, length = 255)
    private String token;
    
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InvitationStatus status = InvitationStatus.PENDING;
    
    @Column(nullable = false)
    private Long createdByUserId;
    
    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;
    
    @Column(name = "accepted_at")
    private LocalDateTime acceptedAt;
    
    @Column(name = "accepted_by_user_id")
    private Long acceptedByUserId;
    
    // Domain methods
    public void accept(Long userId) {
        if (status != InvitationStatus.PENDING) {
            throw new IllegalStateException("Invitation is not pending");
        }
        if (LocalDateTime.now().isAfter(expiresAt)) {
            throw new IllegalStateException("Invitation has expired");
        }
        this.status = InvitationStatus.ACCEPTED;
        this.acceptedAt = LocalDateTime.now();
        this.acceptedByUserId = userId;
    }
    
    public boolean isValid() {
        return status == InvitationStatus.PENDING && LocalDateTime.now().isBefore(expiresAt);
    }
}

public enum InvitationType {
    TEACHER, PARENT, ADMIN
}

public enum InvitationStatus {
    PENDING, ACCEPTED, DECLINED, REVOKED, EXPIRED
}
```

### 4.2 Invitation Lifecycle

```
[CREATED] → [PENDING] → [ACCEPTED] → (User created, Membership created)
                ↓
             [DECLINED]
                ↓
             [REVOKED] (by admin)
                ↓
             [EXPIRED] (by time)
```

### 4.3 Invitation Acceptance Flow

```java
@Service
@Transactional
public class InvitationService {
    
    public InvitationAcceptanceResponse acceptInvitation(String token, AcceptInvitationCommand command) {
        // 1. Validate token
        Invitation invitation = invitationRepository.findByToken(token)
            .orElseThrow(() -> new NotFoundException("Invitation not found"));
        
        if (!invitation.isValid()) {
            throw new BusinessException("Invitation is invalid or expired");
        }
        
        // 2. Check if user already exists
        Optional<User> existingUser = identityService.findUserByEmail(invitation.getEmail());
        
        Long userId;
        if (existingUser.isPresent()) {
            userId = existingUser.get().getId();
        } else {
            // Create new user
            CreateUserCommand createUserCommand = new CreateUserCommand(
                invitation.getEmail(),
                command.password(),
                command.displayName(),
                command.avatarUrl()
            );
            userId = identityService.createUser(createUserCommand);
        }
        
        // 3. Create membership
        MembershipRole role = mapInvitationTypeToRole(invitation.getType());
        membershipService.createMembership(
            invitation.getOrganizationId(),
            userId,
            role
        );
        
        // 4. Accept invitation
        invitation.accept(userId);
        invitationRepository.save(invitation);
        
        // 5. Publish event
        eventPublisher.publishEvent(new InvitationAcceptedEvent(
            invitation.getId(),
            userId,
            invitation.getOrganizationId(),
            role
        ));
        
        // 6. Generate JWT
        String authToken = identityService.generateToken(userId);
        
        return new InvitationAcceptanceResponse(userId, authToken, invitation.getOrganizationId(), role);
    }
}
```

### 4.4 Replay Protection

**Mechanisms:**
1. **Single-use tokens**: Each invitation token can be used only once
2. **Cryptographic signature**: Token includes HMAC signature of invitation data
3. **Status tracking**: Once accepted/declined/revoked, token becomes invalid
4. **Expiration**: Tokens have strict expiration time (default 7 days)
5. **Rate limiting**: Limit invitation creation per organization per time window

---

## 5. ROLE ASSIGNMENT MODEL

### 5.1 Why Role Should NOT Come From Public API

**Security Vulnerability:**
```java
// ❌ VULNERABLE - User can request any role
@PostMapping("/register/teacher")
public ResponseEntity<?> registerTeacher(@RequestBody TeacherRegistrationRequest request) {
    // User sends role=TEACHER in request
    // System trusts the request and assigns TEACHER role
    // PRIVILEGE ESCALATION VULNERABILITY
}
```

### 5.2 Correct Role Assignment Model

**Principle:** Role is derived from authoritative source, not user input.

**Authoritative Sources:**
1. **Invitation**: Role comes from invitation type (TEACHER, PARENT, ADMIN)
2. **Admin Assignment**: Role assigned by existing admin via admin interface
3. **Self-Registration**: Only STUDENT role allowed (default, non-privileged)

### 5.3 Organization-Scoped Membership

**Separation of Identity and Membership:**

```java
// User entity (identity context) - NO ROLE FIELD
@Entity
@Table(name = "users")
public class User extends BaseEntity {
    @Id private Long id;
    @Column(nullable = false, unique = true) private String username;
    @Column(nullable = false) private String passwordHash;
    // NO ROLE HERE
}

// Membership entity (organization context) - ROLE IS HERE
@Entity
@Table(name = "memberships")
public class Membership extends BaseEntity {
    @Id private Long id;
    @Column(nullable = false) private Long userId;
    @Column(nullable = false) private Long organizationId;
    
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private MembershipRole role;  // Role is here, scoped to organization
    
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private MembershipStatus status;
}

public enum MembershipRole {
    STUDENT, TEACHER, PARENT, ADMIN
}
```

**Benefits:**
- User can belong to multiple organizations with different roles
- Role is scoped to organization context
- Identity context doesn't know about roles
- Clean separation of concerns

---

## 6. ACCOUNT LIFECYCLE MODEL

### 6.1 Account States

```java
public enum AccountStatus {
    INVITED,                    // User invited but hasn't registered yet
    PENDING_REGISTRATION,       // Registration started but not completed
    PENDING_EMAIL_VERIFICATION, // Registered, awaiting email verification
    ACTIVE,                     // Fully active, can use system
    SUSPENDED,                  // Temporarily suspended by admin
    ARCHIVED,                   // Soft-deleted, data retained
    PERMANENTLY_DELETED         // Hard-deleted, data removed
}
```

### 6.2 State Transitions

```
[INVITED] 
    ↓ (user clicks invitation link)
[PENDING_REGISTRATION]
    ↓ (user completes registration)
[PENDING_EMAIL_VERIFICATION] (if email provided)
    ↓ (user verifies email)
[ACTIVE]
    ↓ (admin suspends)
[SUSPENDED]
    ↓ (admin reactivates)
[ACTIVE]
    ↓ (admin archives)
[ARCHIVED]
    ↓ (retention period expires)
[PERMANENTLY_DELETED]
```

### 6.3 Allowed Operations Per State

| State | Login | Access Resources | Change Password | Update Profile | Delete |
|-------|-------|------------------|-----------------|----------------|--------|
| INVITED | ❌ | ❌ | ❌ | ❌ | ❌ |
| PENDING_REGISTRATION | ❌ | ❌ | ❌ | ❌ | ❌ |
| PENDING_EMAIL_VERIFICATION | ✅ (limited) | ❌ | ❌ | ❌ | ❌ |
| ACTIVE | ✅ | ✅ | ✅ | ✅ | ❌ |
| SUSPENDED | ❌ | ❌ | ❌ | ❌ | ❌ |
| ARCHIVED | ❌ | ❌ | ❌ | ❌ | ❌ |
| PERMANENTLY_DELETED | ❌ | ❌ | ❌ | ❌ | ❌ |

---

## 7. SERVICE LAYER REDESIGN

### 7.1 Service Architecture

```
IDENTITY CONTEXT
├── application
│   ├── IdentityService (orchestrator)
│   ├── AuthenticationService
│   └── EmailVerificationService
├── domain
│   ├── User (aggregate root)
│   ├── EmailVerificationToken
│   └── PasswordResetToken
└── infrastructure
    └── UserRepository

ONBOARDING CONTEXT
├── application
│   ├── InvitationService (orchestrator)
│   └── OnboardingOrchestrator
├── domain
│   └── Invitation (aggregate root)
└── infrastructure
    └── InvitationRepository

ORGANIZATION CONTEXT
├── application
│   ├── OrganizationService (orchestrator)
│   └── MembershipService
├── domain
│   ├── Organization (aggregate root)
│   └── Membership (aggregate root)
└── infrastructure
    ├── OrganizationRepository
    └── MembershipRepository
```

### 7.2 IdentityService (Application Service)

```java
@Service
@Transactional
public class IdentityService {
    
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final EmailVerificationService emailVerificationService;
    private final ApplicationEventPublisher eventPublisher;
    
    public Long createUser(CreateUserCommand command) {
        validateUniqueness(command.email(), command.username());
        
        User user = new User();
        user.setUsername(command.username());
        user.setPasswordHash(passwordEncoder.encode(command.password()));
        user.setDisplayName(command.displayName());
        user.setStatus(AccountStatus.PENDING_EMAIL_VERIFICATION);
        
        User savedUser = userRepository.save(user);
        
        if (command.email() != null) {
            emailVerificationService.sendVerificationEmail(savedUser, command.email());
        } else {
            savedUser.setStatus(AccountStatus.ACTIVE);
            userRepository.save(savedUser);
        }
        
        eventPublisher.publishEvent(new UserRegisteredEvent(savedUser.getId()));
        return savedUser.getId();
    }
    
    public LoginResponse login(LoginCommand command) {
        User user = authenticate(command.identifier(), command.password());
        validateCanLogin(user);
        String token = jwtService.generateToken(user.getId());
        eventPublisher.publishEvent(new UserLoggedInEvent(user.getId()));
        return new LoginResponse(token, user);
    }
}
```

### 7.3 Transaction Boundaries

```
IDENTITY CONTEXT
├── createUser() - @Transactional
│   ├── User save
│   ├── EmailVerificationToken save
│   └── Event publish (async)
│
└── verifyEmail() - @Transactional
    ├── Token validation
    ├── User update
    ├── Token consumption
    └── Event publish (async)

ONBOARDING CONTEXT
└── acceptInvitation() - @Transactional
    ├── Invitation validation
    ├── IdentityService.createUser() (separate transaction)
    ├── MembershipService.createMembership() (separate transaction)
    ├── Invitation update
    └── Event publish (async)
```

---

## 8. DTO REDESIGN

### 8.1 Command DTOs

**Identity Context:**
```java
public record LoginCommand(
    @NotBlank String identifier,
    @NotBlank String password
) {}

public record CreateUserCommand(
    @ValidEmailIfPresent String email,
    @ValidUsername String username,
    @NotBlank @Size(min = 6, max = 100) String password,
    @NotBlank @Size(min = 2, max = 50) String displayName,
    String avatarUrl
) {}
```

**Onboarding Context:**
```java
public record CreateInvitationCommand(
    @NotBlank @Email String email,
    @NotNull InvitationType type,
    @NotNull Long organizationId,
    String message,
    LocalDateTime expiresAt
) {}

public record AcceptInvitationCommand(
    @NotBlank @Size(min = 6, max = 100) String password,
    @NotBlank @Size(min = 2, max = 50) String displayName,
    String avatarUrl
) {}
```

### 8.2 Avoiding DTO Explosion

**❌ Bad (DTO Explosion):**
```java
public record StudentRegistrationRequest(...) {}
public record TeacherRegistrationRequest(...) {}
public record ParentRegistrationRequest(...) {}
```

**✅ Good (Generic DTOs):**
```java
// Single registration DTO for self-service
public record CreateUserCommand(...) {}

// Role determined by context (invitation)
public record AcceptInvitationCommand(...) {}
```

---

## 9. SECURITY REDESIGN

### 9.1 Privilege Escalation Protection

**Mechanism 1: Invitation-Based Role Assignment**
```java
// Role is never trusted from public API
@PostMapping("/register")
public ResponseEntity<?> register(@RequestBody RegistrationRequest request) {
    // ❌ BAD: request.role() is not trusted
    // ✅ GOOD: role is always STUDENT for self-registration
    User user = userService.createStudent(request);
}
```

### 9.2 Tenant-Aware Authorization

```java
@Component
public class OrganizationAuthorization {
    
    public boolean hasRole(Long userId, Long organizationId, MembershipRole requiredRole) {
        Membership membership = membershipRepository
            .findByUserIdAndOrganizationId(userId, organizationId)
            .orElseThrow(() -> new UnauthorizedException("Not a member"));
        
        return membership.getRole() == requiredRole 
            && membership.getStatus() == MembershipStatus.ACTIVE;
    }
}
```

### 9.3 Defense-in-Depth Architecture

```
Layer 1: Input Validation
├── @Valid annotations on DTOs
├── Custom validators
└── Business validation in services

Layer 2: Authentication & Authorization
├── JWT authentication
├── Role-based authorization
├── Tenant-aware authorization
└── Method-level security

Layer 3: Business Logic Validation
├── Domain invariants
├── State machine validation
└── Permission checks

Layer 4: Rate Limiting & Throttling
├── Endpoint rate limiting
├── IP-based rate limiting
└── User-based rate limiting

Layer 5: Audit & Monitoring
├── Audit logging
├── Security event logging
└── Anomaly detection

Layer 6: Data Protection
├── Password hashing (BCrypt)
├── Token signing (HMAC-SHA256)
└── TLS in transit
```

---

## 10. EVENT ARCHITECTURE

### 10.1 Domain Events

```java
// Identity Context
public record UserRegisteredEvent(Long userId) {}
public record UserLoggedInEvent(Long userId) {}
public record EmailVerifiedEvent(Long userId) {}

// Onboarding Context
public record InvitationCreatedEvent(Long invitationId) {}
public record InvitationAcceptedEvent(Long invitationId, Long userId, Long organizationId, MembershipRole role) {}

// Organization Context
public record MembershipCreatedEvent(Long membershipId, Long userId, Long organizationId, MembershipRole role) {}
```

### 10.2 Event Handlers

**Synchronous:**
```java
@Component
public class InvitationAcceptedEventHandler {
    
    @EventListener
    @Transactional
    public void handle(InvitationAcceptedEvent event) {
        invitationStatisticsService.incrementAccepted(event.organizationId());
        emailService.sendWelcomeEmail(event.userId(), event.organizationId());
    }
}
```

**Asynchronous:**
```java
@Component
public class AsyncEventHandler {
    
    @Async
    @EventListener
    public void handle(UserRegisteredEvent event) {
        emailService.sendWelcomeEmail(event.userId());
        analyticsService.trackUserRegistration(event.userId());
    }
}
```

---

## 11. MIGRATION STRATEGY

### 11.1 Migration Phases

**Phase 1: Preparation (Week 1-2)**
- Create new bounded context packages
- Implement new entities (Invitation, Membership, Organization)
- Implement new repositories and services
- Write unit tests

**Phase 2: Parallel Implementation (Week 3-4)**
- Implement new controllers alongside existing ones
- Mark old endpoints as deprecated
- Add migration warnings
- Set up feature flags

**Phase 3: Data Migration (Week 5-6)**
- Migrate existing users to new User entity
- Create Organization entities
- Create Membership entities
- Migrate role data from User.role to Membership.role
- Validate data integrity

**Phase 4: Gradual Cutover (Week 7-8)**
- Enable new endpoints for beta users
- Monitor metrics and errors
- Gradually increase traffic
- Deprecate old endpoints

**Phase 5: Full Cutover (Week 9-10)**
- Switch all traffic to new endpoints
- Remove old endpoints
- Clean up deprecated code

**Phase 6: Post-Migration (Week 11-12)**
- Monitor system performance
- Fix any issues
- Conduct security audit

### 11.2 Backward Compatibility

**Deprecated Endpoints:**
```java
@RestController
@RequestMapping("/api/v1/auth")
@Deprecated(since = "2.0", forRemoval = true)
public class LegacyAuthController {
    
    @PostMapping("/register/student")
    @Deprecated(since = "2.0", forRemoval = true)
    public ResponseEntity<?> registerStudent(@RequestBody StudentRegistrationRequest request) {
        log.warn("Deprecated endpoint /api/v1/auth/register/student called");
        return identityService.registerStudent(request);
    }
}
```

### 11.3 Feature Flags

```java
@Component
public class FeatureFlags {
    
    @Value("${features.new-auth.enabled:false}")
    private boolean newAuthEnabled;
    
    public boolean isNewAuthEnabled() {
        return newAuthEnabled;
    }
}
```

### 11.4 Data Migration Script

```java
@Component
public class DataMigrationService {
    
    @Transactional
    public void migrateUsersToMemberships() {
        Organization defaultOrg = organizationRepository.findDefault()
            .orElseGet(this::createDefaultOrganization);
        
        List<User> users = userRepository.findAll();
        for (User user : users) {
            if (!membershipRepository.existsByUserIdAndOrganizationId(
                user.getId(), defaultOrg.getId()
            )) {
                Membership membership = new Membership();
                membership.setUserId(user.getId());
                membership.setOrganizationId(defaultOrg.getId());
                membership.setRole(mapLegacyRole(user.getRole()));
                membership.setStatus(MembershipStatus.ACTIVE);
                membershipRepository.save(membership);
            }
        }
    }
}
```

---

## 12. FINAL TARGET STRUCTURE

### 12.1 Package Structure

```
src/main/java/ru/ildar/schoolpoint/
├── identity/
│   ├── application/
│   │   ├── dto/
│   │   │   ├── command/
│   │   │   │   ├── LoginCommand.java
│   │   │   │   ├── CreateUserCommand.java
│   │   │   │   ├── VerifyEmailCommand.java
│   │   │   │   └── PasswordResetConfirmCommand.java
│   │   │   ├── response/
│   │   │   │   ├── LoginResponse.java
│   │   │   │   └── UserResponse.java
│   │   │   └── query/
│   │   │       └── UserQuery.java
│   │   ├── service/
│   │   │   ├── IdentityService.java
│   │   │   └── EmailVerificationService.java
│   │   └── controller/
│   │       └── IdentityController.java
│   ├── domain/
│   │   ├── model/
│   │   │   ├── User.java
│   │   │   ├── AccountStatus.java
│   │   │   └── EmailVerificationToken.java
│   │   ├── repository/
│   │   │   └── UserRepository.java
│   │   └── event/
│   │       └── UserRegisteredEvent.java
│   └── infrastructure/
│       ├── config/
│       │   └── IdentityConfig.java
│       └── security/
│           └── JwtService.java
│
├── onboarding/
│   ├── application/
│   │   ├── dto/
│   │   │   ├── command/
│   │   │   │   ├── CreateInvitationCommand.java
│   │   │   │   └── AcceptInvitationCommand.java
│   │   │   └── response/
│   │   │       └── InvitationResponse.java
│   │   ├── service/
│   │   │   └── InvitationService.java
│   │   └── controller/
│   │       └── InvitationController.java
│   ├── domain/
│   │   ├── model/
│   │   │   ├── Invitation.java
│   │   │   ├── InvitationType.java
│   │   │   └── InvitationStatus.java
│   │   ├── repository/
│   │   │   └── InvitationRepository.java
│   │   └── event/
│   │       └── InvitationAcceptedEvent.java
│   └── infrastructure/
│       ├── config/
│       │   └── OnboardingConfig.java
│       └── email/
│           └── InvitationEmailService.java
│
├── organization/
│   ├── application/
│   │   ├── dto/
│   │   │   ├── command/
│   │   │   │   └── CreateMembershipCommand.java
│   │   │   └── response/
│   │   │       └── MembershipResponse.java
│   │   ├── service/
│   │   │   └── MembershipService.java
│   │   └── controller/
│   │       └── MembershipController.java
│   ├── domain/
│   │   ├── model/
│   │   │   ├── Organization.java
│   │   │   ├── Membership.java
│   │   │   └── MembershipRole.java
│   │   ├── repository/
│   │   │   └── MembershipRepository.java
│   │   └── event/
│   │       └── MembershipCreatedEvent.java
│   └── infrastructure/
│       └── config/
│           └── OrganizationConfig.java
│
└── administration/
    ├── application/
    │   ├── service/
    │   │   └── AdminUserService.java
    │   └── controller/
    │       └── AdminUserController.java
    ├── domain/
    │   ├── model/
    │   │   └── SystemAuditLog.java
    │   └── repository/
    │       └── SystemAuditLogRepository.java
    └── infrastructure/
        └── config/
            └── AdministrationConfig.java
```

### 12.2 Example: IdentityController

```java
package ru.ildar.schoolpoint.identity.application.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.identity.application.dto.command.*;
import ru.ildar.schoolpoint.identity.application.dto.response.*;
import ru.ildar.schoolpoint.identity.application.service.IdentityService;

@RestController
@RequestMapping("/api/v1/identity")
@RequiredArgsConstructor
public class IdentityController {
    
    private final IdentityService identityService;
    
    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginCommand command) {
        LoginResponse response = identityService.login(command);
        return ResponseEntity.ok(response);
    }
    
    @PostMapping("/register/student")
    public ResponseEntity<UserResponse> registerStudent(@Valid @RequestBody CreateUserCommand command) {
        Long userId = identityService.createUser(command);
        UserResponse response = identityService.getUserById(userId);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
    
    @PostMapping("/verify-email")
    public ResponseEntity<EmailVerificationResponse> verifyEmail(
            @Valid @RequestBody VerifyEmailCommand command) {
        identityService.verifyEmail(command);
        return ResponseEntity.ok(new EmailVerificationResponse(true, "Email verified successfully"));
    }
    
    @GetMapping("/me")
    public ResponseEntity<UserResponse> getCurrentUser() {
        Long userId = SecurityContext.getCurrentUserId();
        UserResponse response = identityService.getUserById(userId);
        return ResponseEntity.ok(response);
    }
}
```

### 12.3 Example: InvitationController

```java
package ru.ildar.schoolpoint.onboarding.application.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.onboarding.application.dto.command.*;
import ru.ildar.schoolpoint.onboarding.application.dto.response.*;
import ru.ildar.schoolpoint.onboarding.application.service.InvitationService;

@RestController
@RequestMapping("/api/v1/onboarding/invitations")
@RequiredArgsConstructor
public class InvitationController {
    
    private final InvitationService invitationService;
    
    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<InvitationResponse> createInvitation(
            @Valid @RequestBody CreateInvitationCommand command) {
        Long createdBy = SecurityContext.getCurrentUserId();
        InvitationResponse response = invitationService.createInvitation(command, createdBy);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
    
    @GetMapping("/{token}")
    public ResponseEntity<InvitationDetailsResponse> getInvitation(@PathVariable String token) {
        InvitationDetailsResponse response = invitationService.getInvitationDetails(token);
        return ResponseEntity.ok(response);
    }
    
    @PostMapping("/{token}/accept")
    public ResponseEntity<InvitationAcceptanceResponse> acceptInvitation(
            @PathVariable String token,
            @Valid @RequestBody AcceptInvitationCommand command) {
        InvitationAcceptanceResponse response = invitationService.acceptInvitation(token, command);
        return ResponseEntity.ok(response);
    }
}
```

### 12.4 Example: MembershipController

```java
package ru.ildar.schoolpoint.organization.application.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.organization.application.dto.command.*;
import ru.ildar.schoolpoint.organization.application.dto.response.*;
import ru.ildar.schoolpoint.organization.application.service.MembershipService;

@RestController
@RequestMapping("/api/v1/organizations/{organizationId}/members")
@RequiredArgsConstructor
public class MembershipController {
    
    private final MembershipService membershipService;
    
    @PostMapping
    @PreAuthorize("hasRole('ADMIN') and @organizationAuthorization.isAdmin(#organizationId)")
    public ResponseEntity<MembershipResponse> createMembership(
            @PathVariable Long organizationId,
            @Valid @RequestBody CreateMembershipCommand command) {
        MembershipResponse response = membershipService.createMembership(organizationId, command);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
    
    @GetMapping("/{userId}")
    @PreAuthorize("@organizationAuthorization.isMember(#organizationId)")
    public ResponseEntity<MembershipResponse> getMembership(
            @PathVariable Long organizationId,
            @PathVariable Long userId) {
        MembershipResponse response = membershipService.getMembership(organizationId, userId);
        return ResponseEntity.ok(response);
    }
}
```

---

## Summary

This architecture provides:

1. **Clear bounded contexts** with explicit ownership and responsibilities
2. **Invitation-based onboarding** for privileged roles, preventing privilege escalation
3. **Organization-scoped membership** separating identity from roles
4. **Proper account lifecycle** with state machine validation
5. **Defense-in-depth security** with multiple validation layers
6. **Event-driven architecture** for loose coupling
7. **Gradual migration strategy** with backward compatibility
8. **Production-grade package structure** following DDD principles

The key insight: **Authentication and onboarding are separate concerns**. Identity context handles authentication only. Onboarding context handles invitation flows. Organization context handles membership and roles. This separation prevents privilege escalation vulnerabilities and enables scalable architecture.
