# Audit System

## Current Implementation

### Architecture

Tamper-evident audit trail with SHA-256 hash chain.

**Pipeline:**
```
Business Service → audit.record().created(entity).by(user).commit()
  → AuditDsl → AuditEventComposer → AuditDomainEvent
    → AuditEventListener (AFTER_COMMIT)
      → AuditPersistenceService → AuditPublisherImpl
        → AuditEventEntity.from(record, hashChainService)
          → AuditHashChainService.computeAndAdvance() [PESSIMISTIC_WRITE]
            → AuditEventRepository.save()
```

### AuditEventEntity

All fields immutable (`updatable = false`). Key fields: eventId (UUID), category, eventType, result, riskLevel, actorId, actorUsername, actorRoles (JSONB), targetType, targetId, details (JSONB), correlationId, hash, previousHash, occurredAt.

IMMUTABLE via database trigger (V65).

### Hash Chain

- `AuditHashChainState` — singleton row (id=1), lastHash, lastEventId
- Algorithm: `hash = SHA-256(previousHash + canonicalJson)`
- First record uses ZERO_HASH
- PESSIMISTIC_WRITE lock on chain state for serialization
- CanonicalJsonSerializer — deterministic JSON (sorted keys, RFC 8785 compliant)

### Event Types (9 categories, ~270 events)

Categories: AUTHENTICATION, USER_MANAGEMENT, SECURITY, CONTENT, ASSESSMENT, GAMIFICATION, ORGANIZATION, SYSTEM, REFERENCE_DATA

Generated from `docs/architecture/audit-event-types.yaml` (single source of truth).

### Audit DSL Usage

```java
audit.record()
    .created(subject)
    .from(previousState)    // optional: triggers diff
    .snapshot()             // optional: builds snapshot
    .by(currentUser)
    .commit();
```

### Export

- CSV export with 19 columns + SHA-256 checksum
- JSON export with checksum wrapper
- Max export limit: 100,000 events (configurable)

### Analytics

Statistics, top-actors, top-errors, activity-by-hour, activity-by-day, dashboard, failed-logins, role-changes.

### Event Chaining

Given an eventId, finds its correlationId, then fetches all events with that correlationId ordered by occurredAt ASC.

## Known Issues

- Silent audit failures (exceptions caught and logged, not propagated).
- Generic SYSTEM_SETTING_UPDATED for all navigation mutations (not distinguishable).
- Hardcoded Russian in AuditEventNameResolver fallback.
- 12 deprecated CURRICULUM_* event types retained for historical reading.
- AuditEventChainService throws raw RuntimeException on missing event.
