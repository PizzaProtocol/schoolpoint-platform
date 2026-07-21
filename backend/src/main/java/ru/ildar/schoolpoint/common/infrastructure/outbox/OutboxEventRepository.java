package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Repository for managing outbox event entities with PostgreSQL-optimized queries.
 * Uses FOR UPDATE SKIP LOCKED for distributed lease-based ownership.
 * 
 * Distributed lease ownership model:
 * - processing_token (UUID) is the sole authoritative fencing token
 * - lease_expires_at (TIMESTAMP) is the authoritative lease timeout
 * - lease_version (BIGINT) provides lease update fencing
 * - locked_by is informational metadata only (NOT authoritative ownership field)
 * - locked_by is used for diagnostics/telemetry/debugging only
 * - locked_by does NOT participate in ownership validation
 * - ownership validation uses only: status = 'PROCESSING' AND processing_token = :processingToken
 * - lease expiration detection uses: status = 'PROCESSING' AND lease_expires_at <= :now
 * 
 * Observability fields (non-authoritative):
 * - processing_started_at is for telemetry, metrics, SLA analysis only
 * - processing_started_at does NOT participate in ownership validation
 * - processing_started_at does NOT participate in recovery detection
 * 
 * Lifecycle transitions:
 * - PENDING -> PROCESSING (via acquireEventsForProcessing with lease assignment)
 * - PROCESSING -> PROCESSED (via markAsProcessed with processing_token validation)
 * - PROCESSING -> FAILED (via markAsFailed with processing_token validation)
 * - FAILED -> DEAD (via markAsDead after retry exhaustion)
 * 
 * Recovery semantics:
 * - Recovery targets only expired leases (lease_expires_at <= now)
 * - Active long-running workers are NOT reclaimed
 * - Recovery uses lease_expires_at, NOT processing_started_at
 */
public interface OutboxEventRepository extends JpaRepository<OutboxEventEntity, UUID>, OutboxEventRepositoryCustom {

    /**
     * Finds events with expired leases for recovery.
     * Uses FOR UPDATE SKIP LOCKED to prevent concurrent recovery workers from racing.
     * Bounded by batchSize to prevent large transaction pressure.
     * 
     * Transactional requirement: Must be executed inside an active transaction.
     * 
     * Recovery semantics:
     * - Targets only events with expired leases (lease_expires_at <= now)
     * - Active long-running workers are NOT reclaimed (leases still valid)
     * - processing_token is used for ownership validation during recovery
     * - locked_by is informational only, NOT used for recovery detection
     * - recovery sees orphaned, partially updated, and zombie rows after crash
     */
    @Query(value = """
        SELECT oe.*
        FROM outbox_events oe
        WHERE oe.status = 'PROCESSING' 
        AND oe.lease_expires_at IS NOT NULL
        AND oe.lease_expires_at <= :stuckThreshold 
        ORDER BY oe.lease_expires_at ASC, oe.id ASC
        FOR UPDATE SKIP LOCKED
        LIMIT :batchSize
        """, nativeQuery = true)
    List<OutboxEventEntity> findStuckEventsForRecovery(@Param("stuckThreshold") Timestamp stuckThreshold,
                                                   @Param("batchSize") int batchSize);

    /**
     * Updates event to PROCESSED status.
     * Only allows transition from PROCESSING state with valid ownership.
     * 
     * Transactional requirement: Must be executed inside an active transaction.
     * 
     * Ownership semantics:
     * - processing_token is the authoritative fencing token
     * - locked_by is informational metadata only, NOT used for ownership validation
     * - locked_by is cleared on successful completion
     * 
     * @return number of affected rows (0 if invalid transition or ownership lost)
     */
    @Modifying
    @Query(value = """
        UPDATE outbox_events 
        SET status = 'PROCESSED', 
            processed_at = :processedAt,
            locked_by = NULL,
            processing_token = NULL,
            lease_expires_at = NULL,
            error_message = NULL,
            next_retry_at = NULL,
            processing_started_at = NULL
        WHERE id = :eventId AND status = 'PROCESSING' AND processing_token = :processingToken
        """, nativeQuery = true)
    int markAsProcessed(@Param("eventId") UUID eventId, 
                       @Param("processedAt") Instant processedAt,
                       @Param("processingToken") UUID processingToken);


    /**
     * Updates event to FAILED status.
     * Only allows transition from PROCESSING state with valid ownership.
     * 
     * Transactional requirement: Must be executed inside an active transaction.
     * 
     * Ownership semantics:
     * - processing_token is the authoritative fencing token
     * - locked_by is informational metadata only, NOT used for ownership validation
     * - locked_by is cleared on failure
     * - lease fields (processing_token, lease_expires_at) are cleared on failure
     * 
     * Retry invariants:
     * - retry_count is cumulative historical metric (never reset)
     * - retry_count is monotonic and never decremented or reset
     * - retry bounds controlled by RetryPolicy, not SQL overflow hacks
     * - processing_started_at is retained for telemetry/SLA analysis
     * 
     * @return number of affected rows (0 if invalid transition or ownership lost)
     */
    @Modifying
    @Query(value = """
        UPDATE outbox_events 
        SET status = 'FAILED',
            next_retry_at = :nextRetryAt,
            locked_by = NULL,
            processing_token = NULL,
            lease_expires_at = NULL,
            error_message = :errorMessage,
            retry_count = retry_count + 1
        WHERE id = :eventId AND status = 'PROCESSING' AND processing_token = :processingToken
        """, nativeQuery = true)
    int markAsFailed(@Param("eventId") UUID eventId,
                    @Param("nextRetryAt") Timestamp nextRetryAt,
                    @Param("errorMessage") String errorMessage,
                    @Param("processingToken") UUID processingToken);


    /**
     * Updates event to DEAD status.
     * Only allows transition from FAILED state after retry exhaustion.
     * 
     * Transactional requirement: Must be executed inside an active transaction.
     * 
     * Lifecycle semantics:
     * - DEAD transition only from FAILED state (not from PROCESSING)
     * - Enforces retry exhaustion pattern: PROCESSING -> FAILED -> DEAD
     * - processing_token validation not required (FAILED state has no active lease)
     * - locked_by is informational metadata only
     * 
     * Retry invariants:
     * - retry_count is cumulative historical metric (never reset)
     * - retry_count is monotonic and never decremented or reset
     * - retry bounds controlled by RetryPolicy, not SQL overflow hacks
     * - processing_started_at is retained for telemetry/SLA analysis
     * 
     * @return number of affected rows (0 if invalid transition)
     */
    @Modifying
    @Query(value = """
        UPDATE outbox_events 
        SET status = 'DEAD',
            next_retry_at = NULL,
            locked_by = NULL,
            processing_token = NULL,
            lease_expires_at = NULL,
            error_message = :errorMessage,
            retry_count = retry_count + 1
        WHERE id = :eventId AND status = 'FAILED'
        """, nativeQuery = true)
    int markAsDead(@Param("eventId") UUID eventId,
                  @Param("errorMessage") String errorMessage);


    @Query("SELECT e FROM OutboxEventEntity e WHERE e.status = 'DEAD' ORDER BY e.createdAt DESC, e.id DESC")
    List<OutboxEventEntity> findDeadEvents();

    @Query("SELECT COUNT(e) FROM OutboxEventEntity e WHERE e.status = 'PENDING'")
    long countPending();

    @Query("SELECT COUNT(e) FROM OutboxEventEntity e WHERE e.status = 'PROCESSING'")
    long countProcessing();

    @Query("SELECT COUNT(e) FROM OutboxEventEntity e WHERE e.status = 'FAILED'")
    long countFailed();

    @Query("SELECT COUNT(e) FROM OutboxEventEntity e WHERE e.status = 'DEAD'")
    long countDead();

    /**
     * Deletes PROCESSED events older than retention threshold.
     * Uses CTE pattern with bounded batching to prevent large transaction pressure.
     * 
     * Transactional requirement: Must be executed inside an active transaction.
     * 
     * Cleanup semantics:
     * - oldest-first deletion order (created_at ASC, id ASC)
     * - deterministic deletion order for predictable behavior
     * - bounded transaction pressure via LIMIT
     * - terminal immutable states only (PROCESSED, DEAD)
     * - cleanup never targets PENDING, FAILED, or PROCESSING rows
     * - safe for concurrent cleanup workers via SKIP LOCKED
     * - does not interfere with active processing
     */
    @Modifying
    @Query(value = """
        WITH deletable AS (
            SELECT id FROM outbox_events 
            WHERE status = 'PROCESSED' AND processed_at < :retentionThreshold 
            ORDER BY created_at ASC, id ASC 
            FOR UPDATE SKIP LOCKED
            LIMIT :batchSize
        )
        DELETE FROM outbox_events 
        USING deletable
        WHERE outbox_events.id = deletable.id
        """, nativeQuery = true)
    int deleteProcessedOlderThan(@Param("retentionThreshold") Timestamp retentionThreshold,
                                   @Param("batchSize") int batchSize);

    /**
     * Deletes DEAD events older than retention threshold.
     * Uses CTE pattern with bounded batching to prevent large transaction pressure.
     * 
     * Transactional requirement: Must be executed inside an active transaction.
     * 
     * Cleanup semantics:
     * - oldest-first deletion order (created_at ASC, id ASC)
     * - deterministic deletion order for predictable behavior
     * - bounded transaction pressure via LIMIT
     * - terminal immutable states only (PROCESSED, DEAD)
     * - cleanup never targets PENDING, FAILED, or PROCESSING rows
     * - safe for concurrent cleanup workers via SKIP LOCKED
     * - does not interfere with active processing
     */
    @Modifying
    @Query(value = """
        WITH deletable AS (
            SELECT id FROM outbox_events 
            WHERE status = 'DEAD' AND created_at < :retentionThreshold 
            ORDER BY created_at ASC, id ASC 
            FOR UPDATE SKIP LOCKED
            LIMIT :batchSize
        )
        DELETE FROM outbox_events 
        USING deletable
        WHERE outbox_events.id = deletable.id
        """, nativeQuery = true)
    int deleteDeadOlderThan(@Param("retentionThreshold") Timestamp retentionThreshold,
                            @Param("batchSize") int batchSize);
}
