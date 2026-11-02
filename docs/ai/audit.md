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

## MediaAsset Lifecycle Audit Chain (Task 6)

**Sequence (typical full lifecycle):**
```
MEDIA_ASSET_CREATED (MediaUploadService)
→ MEDIA_ASSET_ATTACHED (PdfFieldService / ExerciseAudioService)
→ MEDIA_ASSET_DETACHED (AdminMediaDocumentManagementService / ExerciseAudioService)
→ MEDIA_ASSET_SOFT_DELETED (AdminMediaAssetHardDeleteService.markDeleted)
→ MEDIA_ASSET_HARD_DELETE_REQUESTED (AdminMediaAssetHardDeleteService.delete entry)
→ MEDIA_ASSET_HARD_DELETED (after mediaStorage.delete + repository.delete)
```

**Contract:** `resourceType = "MEDIA_ASSET"`; `resourceId = MediaAsset.id`; `resourceName = originalName` (or storageKey for legacy DELETED); `details = StringAuditDetails(JSON)` containing `assetType`, `mimeType`, `reason`, `state`, reference counts as applicable.

**File-type coverage:** PDF (`uploadExercisePdf`), audio (`uploadExerciseAudio`), image (`uploadExerciseImage`) — all use same `.custom(AuditEventType.MEDIA_ASSET_CREATED, "MEDIA_ASSET", ...)` contract.

**Isolation:** `AuditDSL.commit()` publishes `AuditDomainEvent`; `AuditEventListener` handles with `@TransactionalEventListener(phase = AFTER_COMMIT)` + `@Transactional(propagation = REQUIRES_NEW)`. Audit failure (caught, logged) never rolls back business transaction; business rollback never rolls back audit (after-commit only).

**Points:**
- Created: `MediaUploadService` (lines 117, 146, 209, 247)
- Attached: `PdfFieldService` (196, 254), `ExerciseAudioService` (195, 241)
- Detached: `AdminMediaDocumentManagementService` (259, 285), `ExerciseAudioService` (336)
- Soft-deleted: `AdminMediaAssetHardDeleteService` (109, 216)
- Hard-requested: `AdminMediaAssetHardDeleteService.delete()` (67)
- Hard-deleted: `AdminMediaAssetHardDeleteService.delete()` (135), `bulkDelete()` loop (231)

**Event table (new / updated for Task 1-5):**

| Code | Category | Risk | Source Point | resourceType | resourceName contract |
|---|---|---|---|---|---|
| MEDIA_ASSET_CREATED | SYSTEM | MEDIUM | MediaUploadService | MEDIA_ASSET | originalName |
| MEDIA_ASSET_ATTACHED | SYSTEM | MEDIUM | PdfFieldService / ExerciseAudioService | MEDIA_ASSET | originalName |
| MEDIA_ASSET_DETACHED | SYSTEM | MEDIUM | AdminMediaDocumentManagementService / ExerciseAudioService | MEDIA_ASSET | originalName |
| MEDIA_ASSET_SOFT_DELETED | SYSTEM | MEDIUM | AdminMediaAssetHardDeleteService (109, 216) | MEDIA_ASSET | originalName |
| MEDIA_ASSET_DELETED | SYSTEM | MEDIUM | AdminMediaAssetHardDeleteService (125) | MEDIA_ASSET | storageKey (legacy) |
| MEDIA_ASSET_HARD_DELETE_REQUESTED | SYSTEM | MEDIUM | AdminMediaAssetHardDeleteService.delete() (67) | MEDIA_ASSET | originalName |
| MEDIA_ASSET_HARD_DELETED | SYSTEM | MEDIUM | AdminMediaAssetHardDeleteService.delete() (135), bulk (231) | MEDIA_ASSET | originalName |
| MEDIA_ASSET_RESTORED | SYSTEM | MEDIUM | *Registered; no emission point (no restore for asset)* | | |
| MEDIA_ASSET_DETACH_FAILED | SYSTEM | MEDIUM | Registered; no active emission point | | |
| MEDIA_ASSET_HARD_DELETE_FAILED | SYSTEM | MEDIUM | Registered; failure paths throw exceptions (not audited separately) | | |

---

## Known Issues

- Silent audit failures (exceptions caught and logged, not propagated).
- Generic SYSTEM_SETTING_UPDATED for all navigation mutations (not distinguishable).
- Hardcoded Russian in AuditEventNameResolver fallback.
- 12 deprecated CURRICULUM_* event types retained for historical reading.
- AuditEventChainService throws raw RuntimeException on missing event.
