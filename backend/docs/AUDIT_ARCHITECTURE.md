# Audit Architecture

## Overview

The audit subsystem provides append-only, immutable logging of all security-critical and business-significant operations. It is designed for production-grade reliability: audit writes never fail the calling business operation, and the system degrades gracefully under database pressure.

## Core Invariant

```
mutation → audit publish → commit → AFTER_COMMIT listener writes audit
```

Every business service follows this sequence:
1. **Before snapshot** (if needed for delta computation)
2. **Mutation** (save / delete / update / assign)
3. **After snapshot** (if needed)
4. **Delta computation** (what changed)
5. **`auditService.logSuccess(AuditCommand)`** — pure business command, no infrastructure context
6. **`incrementTokenVersion()`** — invalidate JWTs for affected users
7. **COMMIT** — Spring transaction commits
8. **AFTER_COMMIT listener** — writes audit event in separate transaction

## Components

### AuditCommand (Business Command)

Pure business value object. Contains **only** business information:

- `eventType` — what happened (enum: 104 event types across 5 categories)
- `targetType` — what was affected (User, Role, System)
- `targetId` — identifier of the affected entity
- `targetName` — human-readable name
- `details` — structured audit details (JSONB: PermissionDelta, RoleAssignmentDelta, RolePermissionDelta, StringAuditDetails)

**AuditCommand contains NO infrastructure context.** No actorId, no username, no IP, no correlationId. All infrastructure context is resolved separately by `AuditContextResolver`.

### AuditContextResolver (Infrastructure Context)

Resolves who performed the action and from where. Uses a chain-of-responsibility pattern with explicit ordering:

| Order | Provider | Condition | Resolves |
|-------|----------|-----------|----------|
| 100 | `WebAuditContextProvider` | HTTP request available | actorId, username, IP, correlationId from SecurityContext + MDC |
| 200 | `MdcAuditContextProvider` | MDC correlationId exists | username="SYSTEM", correlationId from MDC |
| MAX_VALUE | `SystemAuditContextProvider` | Always | `AuditContext.SYSTEM` (fallback) |

### AuditServiceImpl (Service)

- **`logSuccess(command)`**: `@Transactional(MANDATORY)` — participates in caller's transaction. Resolves context, creates `AuditEventRecord`, publishes Spring event.
- **`logFailure(command)`**: `@Transactional(REQUIRES_NEW)` — independent transaction. Directly persists via `AuditEventRepository.save()`. Survives caller rollback (important for login failures).

### AuditEventListener (Listener)

```java
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
@Transactional(propagation = Propagation.REQUIRES_NEW)
public void handleSuccess(AuditEventRecord record) {
    AuditEventEntity entity = AuditEventEntity.from(record);
    repository.save(entity);
}
```

**Production guarantees:**
- **AFTER_COMMIT**: Only writes after business transaction commits. No false positives on rollback.
- **REQUIRES_NEW**: Own transaction. Audit write failure cannot roll back business data.
- **Fail-safe**: All exceptions caught and logged. Never propagates to caller.
- **Full observability**: Log includes eventId, eventType, actorId, actorUsername, targetType, targetId, correlationId, occurredAt.

### AuditEventEntity (Storage)

JPA entity mapped to `audit_events` table. **Append-only**: all columns are `updatable = false`.

- `from(AuditEventRecord)` — factory method. Listener uses only this, never the long constructor.
- `@PrePersist` — sets `createdAt` if null.
- JSONB `details` column with Jackson polymorphism (`@JsonTypeInfo`/`@JsonSubTypes`).

### AuditDetails (Structured Details)

Sealed interface with schema versioning:

| Type | Schema | Use Case |
|------|--------|----------|
| `StringAuditDetails` | `legacy_string@1` | Simple text details |
| `RoleAssignmentDelta` | `role_assignment@1` | oldRole → newRole |
| `RolePermissionDelta` | `role_permissions@1` | Added/removed permission codes |
| `PermissionDelta` | `permission_delta@1` | Before/after/added/removed permission snapshots |

## Transaction Model

### Success Path

```
Business Service (@Transactional)
  ├── mutation (save/delete/update)
  ├── auditService.logSuccess(command)
  │     └── MANDATORY transaction (participates in caller's)
  │     └── publishes AuditEventRecord Spring event
  ├── incrementTokenVersion()
  └── COMMIT
        └── AuditEventListener.handleSuccess()
              └── REQUIRES_NEW transaction
              └── AuditEventEntity.from(record)
              └── repository.save(entity)
```

### Failure Path

```
Business Service (may or may not have transaction)
  └── auditService.logFailure(command)
        └── REQUIRES_NEW transaction (independent)
        └── persistAudit()
              └── try { save } catch { log error }
```

## Audit Coverage Matrix

| Operation | Audit Event | Category | Covered |
|-----------|-------------|----------|---------|
| User login (success) | LOGIN_SUCCESS | AUTHENTICATION | Yes |
| User login (failure) | LOGIN_FAILED | AUTHENTICATION | Yes |
| User logout | LOGOUT | AUTHENTICATION | Yes |
| Email changed | EMAIL_CHANGED | USER_MANAGEMENT | Yes |
| Email verified | EMAIL_VERIFIED | USER_MANAGEMENT | Yes |
| Password changed | PASSWORD_CHANGED | USER_MANAGEMENT | Yes |
| User blocked | USER_BLOCKED | USER_MANAGEMENT | Yes |
| User unblocked | USER_UNBLOCKED | USER_MANAGEMENT | Yes |
| User created by admin | USER_CREATED_BY_ADMIN | USER_MANAGEMENT | Yes |
| System admin created | SYSTEM_ADMIN_CREATED | SECURITY | Yes |
| System bootstrap | SYSTEM_BOOTSTRAP_COMPLETED | SECURITY | Yes |
| Role assigned | ROLE_ASSIGNED | SECURITY | Yes |
| Role removed | ROLE_REMOVED | SECURITY | Yes |
| Role permissions replaced | ROLE_PERMISSIONS_REPLACED | SECURITY | Yes |
| Permission assigned (user) | PERMISSION_ASSIGNED | SECURITY | Yes |
| Permission removed (user) | PERMISSION_REMOVED | SECURITY | Yes |
| Permission granted (delegation) | PERMISSION_GRANTED | SECURITY | Yes |
| Permission revoked (delegation) | PERMISSION_REVOKED | SECURITY | Yes |
| Permission expired | PERMISSION_EXPIRED | SECURITY | Yes |
| Delegation rule created | DELEGATION_RULE_CREATED | SECURITY | Yes |
| Delegation rule removed | DELEGATION_RULE_REMOVED | SECURITY | Yes |
| Delegation rule denied | DELEGATION_RULE_CREATE_DENIED | SECURITY | Yes |
| Staff password reset | STAFF_PASSWORD_RESET | SECURITY | Yes |
| Access recovery | ACCESS_RECOVERY_TEMP_PASSWORD_CREATED | SECURITY | Yes |
| User deleted (admin) | USER_DELETED | USER_MANAGEMENT | Yes |
| User restored (admin) | USER_RESTORED | USER_MANAGEMENT | Yes |
| User updated (admin) | USER_UPDATED_BY_ADMIN | USER_MANAGEMENT | Yes |
| User locked (admin) | USER_LOCKED | USER_MANAGEMENT | Yes |
| User unlocked (admin) | USER_UNLOCKED | USER_MANAGEMENT | Yes |
| User self-registered | USER_SELF_REGISTERED | USER_MANAGEMENT | Yes |
| Subject created/updated/deleted | SUBJECT_* | CONTENT | Yes |
| Program created/updated/deleted | PROGRAM_* | CONTENT | Yes |
| Curriculum created/updated/deleted | CURRICULUM_* | CONTENT | Yes |
| Curriculum grade | CURRICULUM_GRADE_* | CONTENT | Yes |
| Curriculum grade subject | CURRICULUM_GRADE_SUBJECT_* | CONTENT | Yes |
| Topic created/updated | TOPIC_* | CONTENT | Yes |
| Topic proposal | TOPIC_PROPOSAL_* | CONTENT | Yes |
| Class template | CLASS_TEMPLATE_* | CONTENT | Yes |
| Class letter | CLASS_LETTER_* | CONTENT | Yes |
| System health check | SYSTEM_HEALTH_* | SYSTEM | Yes |

## Observability

### Log Events

| Log Level | Event | When |
|-----------|-------|------|
| DEBUG | `AUDIT_PUBLISHED` | Success event published to Spring context |
| INFO | `AUDIT_FAILURE_WRITTEN` | Failure event persisted directly |
| ERROR | `AUDIT_EVENT_WRITE_FAILED` | Listener failed to persist (full context logged) |
| ERROR | `AUDIT_PERSIST_FAILED` | Direct persistence failed (full context logged) |

### Error Log Fields

All audit error logs include:
- `eventId` (UUID)
- `eventType` (enum)
- `actorId` (Long)
- `actorUsername` (String)
- `targetType` (String)
- `targetId` (String)
- `correlationId` (String)
- `occurredAt` (Instant)

## Key Design Decisions

1. **AuditCommand is pure business** — No infrastructure context. Ensures services remain decoupled from HTTP/security/MDC.
2. **Context resolved at publish time** — `AuditContextResolver` runs when `logSuccess()` is called, capturing the current execution context.
3. **AFTER_COMMIT for success** — Prevents false audit records on rolled-back transactions.
4. **REQUIRES_NEW for failure** — Ensures login failures are logged even if the calling context has no transaction.
5. **Fail-safe listener** — Audit write errors are logged but never propagate. Business operations are never affected by audit infrastructure failures.
6. **Append-only entity** — All columns `updatable = false`. Audit history is immutable.
7. **JSONB details** — Structured, queryable audit details with schema versioning for forward compatibility.
8. **Explicit provider ordering** — `@Order` annotations on `AuditContextProvider` implementations. No dependency on Spring registration order.
9. **incrementTokenVersion as system invariant** — `throw IllegalStateException` (not `log.warn`) when affected rows != 1. Violation is a system error.

## Architectural Invariants

1. **AuditCommand** contains only business data (eventType, targetType, targetId, targetName, details).
2. **AuditContext** is resolved by `AuditContextResolver` from the provider chain.
3. **Success audit** is written AFTER_COMMIT in a separate transaction.
4. **Failure audit** is written in REQUIRES_NEW (survives caller rollback).
5. **Audit write errors** never propagate to the caller.
6. **incrementTokenVersion** violation is a system error (IllegalStateException).
7. **Entity creation** uses `AuditEventEntity.from(record)` — listener knows no field ordering.
8. **Provider order** is explicit via `@Order` annotations.
