# JWT Authentication Architecture

## Overview

This document describes the final JWT authentication architecture after security and architecture refactoring. The implementation follows Spring Security best practices with fail-closed semantics, proper exception handling, and clear separation of concerns.

## Request Authentication Flow

```
HTTP Request
    │
    ▼
JwtAuthenticationFilter (OncePerRequestFilter)
    │
    ├─ No Authorization header? → Continue filter chain (anonymous)
    │
    ├─ Has Authorization header?
    │   │
    │   ├─ Extract JWT from "Bearer <token>"
    │   │
    │   ├─ Create JwtAuthenticationToken(jwt) [unauthenticated]
    │   │
    │   ├─ authenticationManager.authenticate(token)
    │   │   │
    │   │   ▼
    │   │ JwtAuthenticationProvider
    │   │   │
    │   │   ├─ parseJwt(jwt) → JwtClaims
    │   │   │   └─ Throws UnauthorizedException on parse failure
    │   │   │
    │   │   ├─ loadUser(userId) → UserEntity
    │   │   │   └─ Throws UnauthorizedException if not found/deleted
    │   │   │
    │   │   ├─ validateAccountStatus(user)
    │   │   │   └─ Throws UnauthorizedException if not ACTIVE
    │   │   │
    │   │   ├─ validateTokenVersion(user, jwtTokenVersion)
    │   │   │   └─ Throws UnauthorizedException if version mismatch
    │   │   │
    │   │   ├─ buildPrincipal(user, claims) → CurrentUser
    │   │   │
    │   │   ├─ convertRoleToAuthorities(role) → List<GrantedAuthority>
    │   │   │
    │   │   ├─ Return JwtAuthenticationToken(currentUser, jwt, authorities) [authenticated]
    │   │   │
    │   │   └─ Catch UnauthorizedException → Throw JwtAuthenticationException
    │   │
    │   ├─ Set SecurityContextHolder.getContext().setAuthentication(authenticatedToken)
    │   │
    │   └─ Catch AuthenticationException → Clear context, re-throw
    │
    ▼
CustomAuthenticationEntryPoint (on AuthenticationException)
    │
    ├─ Log debug (no sensitive data)
    │
    ├─ Return 401 UNAUTHORIZED
    │
    └─ Response: {"error": "Authentication required", "code": "UNAUTHORIZED"}
```

## Responsibility Boundaries

### Filter Layer (`JwtAuthenticationFilter`)
**Responsibilities:**
- Extract JWT from Authorization header
- Create authentication request token
- Delegate to AuthenticationManager
- Set authenticated token in SecurityContext
- Re-throw AuthenticationException (fail-closed)

**Does NOT:**
- Parse JWT
- Load user from database
- Validate account status
- Convert roles to authorities
- Know about JwtException
- Swallow authentication failures

### Provider Layer (`JwtAuthenticationProvider`)
**Responsibilities:**
- Parse and validate JWT structure
- Load user from database
- Validate account status
- Validate token version
- Build principal (CurrentUser)
- Convert role to authorities
- Return authenticated token
- Convert business exceptions to Spring Security exceptions

**Does NOT:**
- Know about HTTP details
- Set SecurityContext
- Know about JWT parsing internals (delegated to JwtService)

### Service Layer (`AuthService`)
**Responsibilities:**
- Orchestrate login flow
- User registration
- Password authentication via AuthenticationManager
- JWT token issuance

**Does NOT:**
- Handle request authentication (that's JwtAuthenticationProvider's job)
- Set SecurityContext directly (uses AuthenticationManager)

### Support Components

**JwtService:**
- Generate JWT access tokens
- Parse JWT structure
- Extract claims
- Validate signature/expiration
- Throw JwtException on parse failures

**AccountStatusValidator:**
- Validate user account status
- Throw UnauthorizedException for non-ACTIVE status

**CredentialSecurityPolicy:**
- Validate token version
- Throw UnauthorizedException for version mismatch

**CurrentUserProvider:**
- Build CurrentUser from JwtClaims
- Convert JWT claims to domain principal

**RoleAuthorityConverter:**
- Convert Role enum to Spring Security authorities
- Format: "ROLE_" + role.name()

## Exception Flow

```
JwtService.parseJwt()
    │
    ├─ JwtException / IllegalArgumentException
    │   ▼
    │   UnauthorizedException("Invalid token")
    │       │
    │       ▼
    │   JwtAuthenticationProvider catches
    │       │
    │       ▼
    │   JwtAuthenticationException("Authentication failed")
    │       │
    │       ▼
    │   JwtAuthenticationFilter catches AuthenticationException
    │       │
    │       ▼
    │   CustomAuthenticationEntryPoint.commence()
    │       │
    │       ▼
    │   HTTP 401 Response
    │

UserRepository.findNonDeletedById()
    │
    ├─ User not found or deleted
    │   ▼
    │   UnauthorizedException("Invalid token")
    │       │
    │       ▼
    │   JwtAuthenticationException("Authentication failed")
    │       │
    │       ▼
    │   HTTP 401 Response
    │

AccountStatusValidator.validateActive()
    │
    ├─ User not ACTIVE (BLOCKED, PENDING_EMAIL_VERIFICATION, DELETED)
    │   ▼
    │   UnauthorizedException("User is blocked" / "Email verification required" / "User is deleted")
    │       │
    │       ▼
    │   JwtAuthenticationException("Authentication failed")
    │       │
    │       ▼
    │   HTTP 401 Response
    │

CredentialSecurityPolicy.validateTokenVersion()
    │
    ├─ Token version mismatch
    │   ▼
    │   UnauthorizedException("Token is no longer valid")
    │       │
    │       ▼
    │   JwtAuthenticationException("Authentication failed")
    │       │
    │       ▼
    │   HTTP 401 Response
    │
```

**Exception Hierarchy:**

```
RuntimeException
    │
    ├─ BaseException (business exceptions)
    │   │
    │   └─ UnauthorizedException
    │       ├─ "Invalid token" (parse failure, user not found, deleted)
    │       ├─ "User is blocked"
    │       ├─ "Email verification required"
    │       ├─ "User is deleted"
    │       └─ "Token is no longer valid" (version mismatch)
    │
    └─ AuthenticationException (Spring Security)
        │
        └─ JwtAuthenticationException
            └─ "Authentication failed" (wraps all UnauthorizedException causes)
```

**Key Design Decision:**
All authentication failure modes are mapped to a single `JwtAuthenticationException` with generic message "Authentication failed". Specific failure reasons are intentionally not exposed to clients to prevent information leakage (e.g., user existence, specific error conditions).

## Class Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        Filter Layer                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  JwtAuthenticationFilter                                        │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ - authenticationManager: AuthenticationManager          │   │
│  │ + doFilterInternal(request, response, chain)            │   │
│  └─────────────────────────────────────────────────────────┘   │
│                      │                                         │
│                      │ creates                                 │
│                      ▼                                         │
│  JwtAuthenticationToken (AbstractAuthenticationToken)          │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ - jwtToken: String (final)                              │   │
│  │ - principal: Object (final)                             │   │
│  │ + JwtAuthenticationToken(jwt) [unauthenticated]        │   │
│  │ + JwtAuthenticationToken(principal, jwt, authorities) │   │
│  │   [authenticated]                                       │   │
│  │ + getCredentials(): jwtToken                            │   │
│  │ + getPrincipal(): principal                             │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ delegates to
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Provider Layer                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  JwtAuthenticationProvider (AuthenticationProvider)             │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ - jwtService: JwtService                               │   │
│  │ - userRepository: UserRepository                       │   │
│  │ - accountStatusValidator: AccountStatusValidator        │   │
│  │ - credentialSecurityPolicy: CredentialSecurityPolicy   │   │
│  │ - currentUserProvider: CurrentUserProvider              │   │
│  │ + authenticate(authentication): Authentication          │   │
│  │ + supports(Class<?>): boolean                           │   │
│  │ - parseJwt(jwt): JwtClaims                              │   │
│  │ - loadUser(userId): UserEntity                          │   │
│  │ - validateAccountStatus(user)                            │   │
│  │ - validateTokenVersion(user, jwtTokenVersion)            │   │
│  │ - buildPrincipal(user, claims): CurrentUser             │   │
│  │ - convertRoleToAuthorities(role): List<GrantedAuthority>│   │
│  └─────────────────────────────────────────────────────────┘   │
│                      │                                         │
│                      │ uses                                    │
│                      ▼                                         │
│  RoleAuthorityConverter (utility)                              │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ + toAuthorities(role): List<SimpleGrantedAuthority>     │   │
│  │ + toAuthority(role): SimpleGrantedAuthority             │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ uses
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Service Layer                                │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  JwtAuthenticationService                                       │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ - jwtService: JwtService                               │   │
│  │ - userRepository: UserRepository                       │   │
│  │ - accountStatusValidator: AccountStatusValidator        │   │
│  │ - credentialSecurityPolicyService: ...                 │   │
│  │ - currentUserProvider: CurrentUserProvider              │   │
│  │ + authenticate(jwt): CurrentUser                        │   │
│  │ - parseJwt(jwt): JwtClaims                              │   │
│  │ - loadUser(userId): UserEntity                          │   │
│  │ - validateAccountStatus(user)                            │   │
│  │ - validateTokenVersion(user, jwtTokenVersion)            │   │
│  │ - buildPrincipal(user, claims): CurrentUser             │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ uses
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Domain Model                                 │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  CurrentUser (record)                                           │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ - userId: Long (immutable)                              │   │
│  │ - role: Role (immutable enum)                           │   │
│  │ - identifier: String (immutable, nullable)              │   │
│  │ + isAdmin(): boolean                                    │   │
│  │ + isTeacher(): boolean                                  │   │
│  │ + isStudent(): boolean                                  │   │
│  │ + isParent(): boolean                                   │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Security Properties

### Fail-Closed Behavior
- Authentication failures always throw `AuthenticationException`
- Filter never silently continues after failed authentication
- No authentication swallowing
- Invalid JWT → 401 response
- Missing JWT → anonymous access (explicit permitAll endpoints)

### Logging Policy
- Debug level only (no info/warn/error for auth failures)
- No sensitive data in logs:
  - No userId
  - No email
  - No token content
  - No exception messages that might leak internals
- Generic messages only:
  - "JWT parsing failed"
  - "User not found or deleted"
  - "JWT missing subject"
  - "JWT authentication failed"

### Thread-Local Cleanup
- Spring Security automatically clears SecurityContext via `SecurityContextHolderFilter` (Spring 6) or `SecurityContextPersistenceFilter` (Spring 5)
- No manual cleanup needed in filter
- Thread pools are safe from context leakage
- **Async execution note:** For `@Async` or `CompletableFuture`, SecurityContext is NOT automatically propagated. Applications must configure `DelegatingSecurityContextRunnable`/`DelegatingSecurityContextCallable` explicitly if async context propagation is needed.

### Race Condition Semantics
Authentication captures a snapshot of user state at authentication time. Changes during request execution are acceptable for stateless JWT:

- **User deleted mid-request:** Repository filters deleted users (`findNonDeletedById`), authentication fails with "Invalid token". Acceptable - deleted users should not have access.
- **Token version changes mid-request:** Not handled. Request completes with authentication state captured at request start. Token version changes (e.g., password reset) take effect on next request.
- **Role changes mid-request:** Not handled. Request completes with role captured in JWT. Role changes take effect on next authentication (next request or re-login).
- **Account status changes mid-request:** Not handled. If user is blocked during request, current request completes but subsequent requests fail authentication.

This consistency model is standard for stateless JWT authentication and provides predictable semantics: authentication state is immutable for the duration of a request.

### CurrentUser Security
- **Immutable record** - no mutable state
- **No entity references** - decoupled from persistence layer
- **No lazy loading** - no Hibernate session coupling
- **Serializable** - safe for serialization (all fields are simple types)
- **Privilege escalation prevention:**
  - No setters
  - Role is enum, not string (prevents arbitrary role assignment)
  - Cannot be modified after construction

### JwtAuthenticationToken Security
- **Immutable** - final class with final fields
- **No mutable authorities exposure** - authorities set in constructor
- **No privilege escalation vectors** - authenticated flag is final and set only in constructor
- **Correct inheritance hierarchy** - extends `AbstractAuthenticationToken`

## Recommended Production Architecture

### Current Implementation Assessment

The current implementation already follows Spring Security best practices:

✅ **Uses standard Spring Security flow**
- Filter → AuthenticationManager → AuthenticationProvider → SecurityContext
- Custom AuthenticationEntryPoint for error handling
- Custom AuthenticationProvider for JWT validation

✅ **Minimizes custom infrastructure**
- Only one custom filter: `JwtAuthenticationFilter`
- Only one custom provider: `JwtAuthenticationProvider`
- One custom token: `JwtAuthenticationToken` (necessary for JWT)
- One custom exception: `JwtAuthenticationException` (necessary to bridge business exceptions to Spring Security)

✅ **Avoids pseudo-enterprise abstractions**
- No unnecessary facades
- No over-engineered service layers
- Clear separation of concerns
- Each class has single responsibility

✅ **Fail-closed behavior**
- Authentication failures always throw
- No silent failures
- Clear error responses

✅ **Deterministic authentication semantics**
- Consistency model documented
- Race condition semantics documented
- Thread-local cleanup guaranteed by Spring Security

### No Changes Recommended

The current architecture is production-ready and follows Spring Security best practices. No additional refactoring is needed.

### Optional Enhancements (Not Required)

If desired, these optional enhancements could be considered but are not necessary:

1. **JWT Refresh Token Flow:** Add refresh token mechanism for long-lived sessions
2. **Token Revocation List:** Add Redis-based token revocation for immediate revocation
3. **Rate Limiting:** Add rate limiting on authentication endpoints
4. **Audit Logging:** Add audit log for authentication events (separate from debug logging)
5. **Multi-Factor Authentication:** Add MFA support for sensitive operations

These are feature additions, not architectural fixes.

## Summary

The JWT authentication architecture is now:

- **Secure:** Fail-closed, no information leakage, proper exception handling
- **Maintainable:** Clear separation of concerns, single responsibility principle
- **Spring-Native:** Uses standard Spring Security patterns, minimal custom infrastructure
- **Well-Documented:** All security properties, race conditions, and semantics explicitly documented
- **Production-Ready:** Thread-safe, immutable components, proper cleanup guarantees

The refactoring addressed all identified issues:
1. ✅ No authentication swallowing behavior
2. ✅ Filter does not know JwtException
3. ✅ No manual SecurityContext creation (uses AuthenticationManager)
4. ✅ No role-to-authorities conversion in filter (delegated to provider)
5. ✅ Race condition semantics documented
6. ✅ Thread-local cleanup documented
7. ✅ CurrentUserAuthenticationToken verified secure
8. ✅ CurrentUser verified secure (immutable record, no entity references)
9. ✅ Centralized logging policy (no sensitive data)
10. ✅ Unified exception hierarchy (business vs Spring Security)
11. ✅ JwtAuthenticationToken justified (standard Spring Security pattern)
12. ✅ Architecture verified against Spring Security best practices
13. ✅ Complete documentation with flow diagrams
