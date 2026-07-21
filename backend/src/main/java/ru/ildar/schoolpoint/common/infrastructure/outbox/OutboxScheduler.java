package ru.ildar.schoolpoint.common.infrastructure.outbox;

import jakarta.persistence.EntityManager;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry.EventCreated;
import ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry.OutboxTelemetryPublisher;
import ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry.StaleOwnershipRecovered;
import ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry.TelemetryTimingContext;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Scheduled coordinator for outbox event processing.
 * Uses PostgreSQL FOR UPDATE SKIP LOCKED for distributed lease ownership.
 * 
 * <p>Distributed lease ownership model:
 * <ul>
 *   <li>Acquires events with processing_token and lease_expires_at assignment</li>
 *   <li>Lease duration controls worker ownership timeout</li>
 *   <li>Recovery targets only expired leases (lease_expires_at <= now)</li>
 *   <li>Active long-running workers are NOT reclaimed</li>
 * </ul>
 */
@Component
public class OutboxScheduler {

    private static final int BATCH_SIZE = 50;
    private static final Duration LEASE_DURATION = Duration.ofMinutes(5);

    private final OutboxEventRepository outboxEventRepository;
    private final OutboxProcessorService outboxProcessorService;
    private final EntityManager entityManager;
    private final OutboxTelemetryPublisher telemetryPublisher;
    private final OutboxLoadControl loadControl;
    private final String workerId;

    public OutboxScheduler(OutboxEventRepository outboxEventRepository,
                          OutboxProcessorService outboxProcessorService,
                          EntityManager entityManager,
                          OutboxTelemetryPublisher telemetryPublisher,
                          OutboxLoadControl loadControl) {
        this.outboxEventRepository = outboxEventRepository;
        this.outboxProcessorService = outboxProcessorService;
        this.entityManager = entityManager;
        this.telemetryPublisher = telemetryPublisher;
        this.loadControl = loadControl;
        this.workerId = "worker-" + UUID.randomUUID();
    }

    /**
     * Main processing loop - acquires events and delegates execution.
     *
     * <p><strong>Transaction boundary:</strong> this method is intentionally
     * <em>not</em> {@code @Transactional}. The acquisition
     * ({@link OutboxEventRepositoryImpl#acquireEventsForProcessing}) and
     * each per-event execution
     * ({@link OutboxProcessorService#executeSingleEvent}) are each
     * independent transactions. The scheduler is a pure coordinator.
     *
     * <p>Wrapping this method in {@code @Transactional} would be incorrect:
     * the acquisition UPDATE performed by
     * {@code acquireEventsForProcessing} would be uncommitted when
     * {@code executeSingleEvent} starts its own {@code REQUIRES_NEW}
     * transaction. PostgreSQL's {@code READ COMMITTED} isolation would then
     * prevent the processor from observing the new
     * {@code processing_token}, so
     * {@link OutboxEventRepository#markAsProcessed} would match 0 rows and
     * the event would stay stuck in {@code PROCESSING} forever.
     *
     * <p>Per-event transactional independence also gives the canonical
     * Outbox property: a poison event does not roll back the acquisition of
     * healthy events in the same batch.
     */
    @Scheduled(fixedDelayString = "${outbox.load-control.base-poll-interval-ms:10000}")
    public void processOutboxBatch() {
        // Check load control and backpressure
        if (!loadControl.shouldAcquireLeases()) {
            return;
        }

        // Get queue pressure metrics (countPending opens its own short TX)
        long pendingCount = outboxEventRepository.countPending();
        loadControl.adjustForQueuePressure((int) pendingCount);

        // Acquire events atomically with FOR UPDATE SKIP LOCKED.
        // This is its own transaction (acquireEventsForProcessing is
        // @Transactional). It commits here, so the row update is visible
        // to the processor transactions that follow.
        int batchSize = loadControl.getBatchSize();
        var timing = TelemetryTimingContext.start(null, null);
        List<OutboxEventEntity> events = outboxEventRepository.acquireEventsForProcessing(
            batchSize, Instant.now(), workerId, LEASE_DURATION);
        timing.record("acquisition");
        
        if (events.isEmpty()) {
            return;
        }

        // Emit event acquisition telemetry
        telemetryPublisher.publish(new EventCreated("outbox", "acquisition"));

        // Detach entities to prevent dirty-checking collisions
        for (OutboxEventEntity event : events) {
            entityManager.detach(event);
        }

        // Execute via processor service. Each call opens its own
        // REQUIRES_NEW transaction, sees the committed acquisition row,
        // and independently commits its state transition.
        loadControl.recordProcessingStart();
        try {
            for (OutboxEventEntity event : events) {
                outboxProcessorService.executeSingleEvent(event.getId());
            }
        } finally {
            loadControl.recordProcessingComplete();
        }
    }

    /**
     * Recovery mechanism for stuck events.
     * Resets events stuck in PROCESSING for too long.
     */
    @Scheduled(fixedDelay = 60000)
    @Transactional
    public void recoverStuckEvents() {
        var timing = TelemetryTimingContext.start(null, null);
        Instant staleThreshold = Instant.now().minus(LEASE_DURATION);
        List<OutboxEventEntity> stuckEvents = outboxEventRepository.findStuckEventsForRecovery(
            Timestamp.from(staleThreshold), BATCH_SIZE);
        timing.record("recovery");
        
        if (stuckEvents.isEmpty()) {
            return;
        }

        int recovered = 0;
        for (OutboxEventEntity event : stuckEvents) {
            // Use markAsFailed to transition stuck events to FAILED state
            // This allows them to be retried via the normal acquisition path
            int updated = outboxEventRepository.markAsFailed(
                event.getId(),
                Timestamp.from(Instant.now().plusSeconds(30)),
                "Stuck in PROCESSING for too long",
                event.getProcessingToken()
            );
            if (updated > 0) {
                recovered++;
                telemetryPublisher.publish(new StaleOwnershipRecovered(event.getId(), workerId, Instant.now()));
            }
        }
    }
}
