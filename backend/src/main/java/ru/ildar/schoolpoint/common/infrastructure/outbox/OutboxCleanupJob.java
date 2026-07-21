package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;

/**
 * Scheduled cleanup job for retaining outbox event tables.
 * Deletes old PROCESSED and DEAD events based on configurable retention periods.
 */
@Component
public class OutboxCleanupJob {

    private static final Logger log = LoggerFactory.getLogger(OutboxCleanupJob.class);

    private final OutboxEventRepository outboxEventRepository;
    private final ProcessedEventRepository processedEventRepository;
    private final OutboxCleanupProperties properties;

    public OutboxCleanupJob(OutboxEventRepository outboxEventRepository,
                           ProcessedEventRepository processedEventRepository,
                           OutboxCleanupProperties properties) {
        this.outboxEventRepository = outboxEventRepository;
        this.processedEventRepository = processedEventRepository;
        this.properties = properties;
    }

    /**
     * Cleans up old PROCESSED outbox events.
     * Runs daily at 2 AM.
     */
    @Scheduled(cron = "0 0 2 * * ?")
    @Transactional
    public void cleanupProcessedEvents() {
        Instant threshold = Instant.now().minusSeconds(properties.processedRetentionDays() * 86400L);
        log.info("Starting cleanup of PROCESSED outbox events older than {} days", properties.processedRetentionDays());

        int totalDeleted = 0;
        int batchDeleted;
        do {
            batchDeleted = outboxEventRepository.deleteProcessedOlderThan(Timestamp.from(threshold), properties.batchSize());
            totalDeleted += batchDeleted;
            if (batchDeleted > 0) {
                log.debug("Deleted batch of {} PROCESSED events", batchDeleted);
            }
        } while (batchDeleted >= properties.batchSize());

        log.info("Completed cleanup of PROCESSED outbox events. Total deleted: {}", totalDeleted);
    }

    /**
     * Cleans up old DEAD outbox events.
     * Runs daily at 3 AM.
     */
    @Scheduled(cron = "0 0 3 * * ?")
    @Transactional
    public void cleanupDeadEvents() {
        Instant threshold = Instant.now().minusSeconds(properties.deadRetentionDays() * 86400L);
        log.info("Starting cleanup of DEAD outbox events older than {} days", properties.deadRetentionDays());

        int totalDeleted = 0;
        int batchDeleted;
        do {
            batchDeleted = outboxEventRepository.deleteDeadOlderThan(Timestamp.from(threshold), properties.batchSize());
            totalDeleted += batchDeleted;
            if (batchDeleted > 0) {
                log.debug("Deleted batch of {} DEAD events", batchDeleted);
            }
        } while (batchDeleted >= properties.batchSize());

        log.info("Completed cleanup of DEAD outbox events. Total deleted: {}", totalDeleted);
    }

    /**
     * Cleans up old processed_events entries for idempotency tracking.
     * Runs daily at 4 AM.
     */
    @Scheduled(cron = "0 0 4 * * ?")
    @Transactional
    public void cleanupProcessedEventEntries() {
        Instant threshold = Instant.now().minusSeconds(properties.processedRetentionDays() * 86400L);
        log.info("Starting cleanup of processed_events entries older than {} days", properties.processedRetentionDays());

        int totalDeleted = 0;
        int batchDeleted;
        do {
            batchDeleted = processedEventRepository.deleteOlderThan(Timestamp.from(threshold), properties.batchSize());
            totalDeleted += batchDeleted;
            if (batchDeleted > 0) {
                log.debug("Deleted batch of {} processed_events entries", batchDeleted);
            }
        } while (batchDeleted >= properties.batchSize());

        log.info("Completed cleanup of processed_events entries. Total deleted: {}", totalDeleted);
    }
}
