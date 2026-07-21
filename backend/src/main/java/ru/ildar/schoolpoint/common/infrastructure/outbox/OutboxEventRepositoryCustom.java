package ru.ildar.schoolpoint.common.infrastructure.outbox;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * Custom repository interface for outbox event operations requiring explicit SQL mapping.
 */
public interface OutboxEventRepositoryCustom {

    /**
     * Atomically acquires events for processing using FOR UPDATE SKIP LOCKED.
     * Uses JdbcTemplate for explicit RETURNING mapping.
     * 
     * @param batchSize maximum number of events to acquire
     * @param now current timestamp
     * @param workerId worker identifier
     * @param leaseDuration lease duration
     * @return acquired events with assigned processing tokens and active leases
     */
    List<OutboxEventEntity> acquireEventsForProcessing(int batchSize, Instant now, String workerId, Duration leaseDuration);
}
