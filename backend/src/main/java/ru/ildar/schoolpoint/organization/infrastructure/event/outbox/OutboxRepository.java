package ru.ildar.schoolpoint.organization.infrastructure.event.outbox;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Repository for outbox messages.
 * 
 * <p>CRITICAL: This is an infrastructure component for reliable event publishing.
 * 
 * <p>Responsibilities:
 * - Persist outbox messages
 * - Query pending messages for processing
 * - Mark messages as processed/failed
 * - Cleanup old processed messages
 */
@Repository
public interface OutboxRepository extends JpaRepository<OutboxMessage, Long> {

    /**
     * Find pending messages ordered by creation time.
     * 
     * <p>Used by background job to process pending events.
     */
    @Query("SELECT m FROM OutboxMessage m WHERE m.status = 'PENDING' ORDER BY m.createdAt ASC")
    List<OutboxMessage> findPendingMessages();

    /**
     * Find pending messages with retry count below threshold.
     * 
     * <p>Prevents infinite retry of failed messages.
     */
    @Query("SELECT m FROM OutboxMessage m WHERE m.status = 'PENDING' AND m.retryCount < :maxRetries ORDER BY m.createdAt ASC")
    List<OutboxMessage> findPendingMessagesWithMaxRetries(@Param("maxRetries") int maxRetries);

    /**
     * Find messages older than specified time (for cleanup).
     * 
     * <p>Used to clean up old processed messages.
     */
    @Query("SELECT m FROM OutboxMessage m WHERE m.status = 'PROCESSED' AND m.processedAt < :cutoff")
    List<OutboxMessage> findProcessedMessagesOlderThan(@Param("cutoff") LocalDateTime cutoff);

    /**
     * Delete processed messages older than specified time.
     * 
     * <p>Used for cleanup job.
     */
    @Query("DELETE FROM OutboxMessage m WHERE m.status = 'PROCESSED' AND m.processedAt < :cutoff")
    void deleteProcessedMessagesOlderThan(@Param("cutoff") LocalDateTime cutoff);

    /**
     * Count pending messages.
     * 
     * <p>Used for monitoring/alerting.
     */
    @Query("SELECT COUNT(m) FROM OutboxMessage m WHERE m.status = 'PENDING'")
    long countPendingMessages();

    /**
     * Count failed messages.
     * 
     * <p>Used for monitoring/alerting.
     */
    @Query("SELECT COUNT(m) FROM OutboxMessage m WHERE m.status = 'FAILED'")
    long countFailedMessages();
}
