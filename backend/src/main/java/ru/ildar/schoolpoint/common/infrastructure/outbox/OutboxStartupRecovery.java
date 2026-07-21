package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Startup recovery component that reclaims events with expired leases before scheduler starts.
 * Uses lease_expires_at threshold to detect stuck events.
 * 
 * <p>Distributed lease recovery semantics:
 * <ul>
 *   <li>Targets only events with expired leases (lease_expires_at <= now)</li>
 *   <li>Active long-running workers are NOT reclaimed (leases still valid)</li>
 *   <li>Uses processing_token for ownership validation during recovery</li>
 *   <li>Enforces retry exhaustion pattern: PROCESSING -> FAILED -> DEAD</li>
 * </ul>
 * 
 * Each event recovery runs in its own transaction to prevent rollback cascading.
 */
@Component
public class OutboxStartupRecovery {

    private static final Logger log = LoggerFactory.getLogger(OutboxStartupRecovery.class);
    private static final String STALE_PROCESSING_ERROR = "Stuck in PROCESSING for too long";

    private final OutboxEventRepository outboxEventRepository;
    private final RetryPolicy retryPolicy;
    private final OutboxProperties outboxProperties;
    private final Clock clock;

    public OutboxStartupRecovery(OutboxEventRepository outboxEventRepository,
                                  RetryPolicy retryPolicy,
                                  OutboxProperties outboxProperties,
                                  Clock clock) {
        this.outboxEventRepository = outboxEventRepository;
        this.retryPolicy = retryPolicy;
        this.outboxProperties = outboxProperties;
        this.clock = clock;
    }

    /**
     * Executes startup recovery sweep after application is fully ready.
     * Reclaims events stuck in PROCESSING state using processingStartedAt threshold.
     * 
 * This method is NON-transactional to avoid large transaction scope.
     * Each event recovery runs in its own transaction via recoverSingleEvent().
     */
    @EventListener(ApplicationReadyEvent.class)
    public void recoverStuckEventsOnStartup() {
        Instant now = OutboxTime.now(clock);
        Instant staleThreshold = now.minus(outboxProperties.recovery().staleThreshold());
        List<OutboxEventEntity> stuckEvents = outboxEventRepository.findStuckEventsForRecovery(
            Timestamp.from(staleThreshold), 
            outboxProperties.recovery().batchSize()
        );

        if (stuckEvents.isEmpty()) {
            log.info("Startup recovery completed. No stuck events found.");
            return;
        }

        int recovered = 0;
        for (OutboxEventEntity event : stuckEvents) {
            try {
                recoverSingleEvent(event);
                recovered++;
            } catch (Exception e) {
                log.error("Failed to recover stale event. eventId={}", event.getId(), e);
                // Continue with next event - don't let one failure stop entire recovery
            }
        }
        
        log.info("Startup recovery completed. Total events recovered: {}", recovered);
    }

    /**
     * Recovers a single stuck event in its own transaction.
     * 
 * Transaction boundary is per-event to prevent:
     * - long transaction duration
     * - rollback cascading
     * - large lock scope
     * 
 * Ownership fencing is validated by repository mutation queries.
 */
    @Transactional
    public void recoverSingleEvent(OutboxEventEntity event) {
        UUID processingToken = event.getProcessingToken();
        
        int nextRetryAttempt = event.getRetryCount() + 1;
        
        // Delegate retry decision to RetryPolicy
        // Stale processing events are transient (process crash, not data issue)
        RetryDecision decision = retryPolicy.decideRetry(FailureCategory.TRANSIENT, nextRetryAttempt);
        
        if (decision.deadLetter()) {
            int updated = outboxEventRepository.markAsFailed(
                event.getId(),
                decision.nextRetryAt() != null ? Timestamp.from(decision.nextRetryAt()) : null,
                STALE_PROCESSING_ERROR,
                processingToken
            );
            if (updated > 0) {
                // After FAILED transition, mark as DEAD
                outboxEventRepository.markAsDead(
                    event.getId(),
                    STALE_PROCESSING_ERROR
                );
                log.info("Recovered stale event as DEAD. eventId={}, retryAttempt={}", event.getId(), nextRetryAttempt);
            } else {
                log.warn("Failed to recover stale event as FAILED (ownership lost). eventId={}", event.getId());
            }
        } else {
            int updated = outboxEventRepository.markAsFailed(
                event.getId(),
                decision.nextRetryAt() != null ? Timestamp.from(decision.nextRetryAt()) : null,
                STALE_PROCESSING_ERROR,
                processingToken
            );
            if (updated > 0) {
                log.info("Recovered stale event as FAILED. eventId={}, retryAttempt={}, nextRetryAt={}", 
                    event.getId(), nextRetryAttempt, decision.nextRetryAt());
            } else {
                log.warn("Failed to recover stale event as FAILED (ownership lost). eventId={}", event.getId());
            }
        }
    }
}
