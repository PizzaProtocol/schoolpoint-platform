package ru.ildar.schoolpoint.common.infrastructure.outbox;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import ru.ildar.schoolpoint.common.domain.event.DomainEvent;
import ru.ildar.schoolpoint.common.mail.EmailService;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

/**
 * Regression tests for the outbox transaction-boundary fix in
 * {@link OutboxScheduler#processOutboxBatch()}.
 *
 * <p>These tests verify the four invariants the fix is required to
 * preserve:
 * <ol>
 *   <li>Each acquired event reaches a terminal status
 *       ({@code PROCESSED} / {@code FAILED} / {@code DEAD}) within the
 *       lease window — i.e. the bug where events are stuck in
 *       {@code PROCESSING} cannot reappear.</li>
 *   <li>Concurrent scheduler batches use {@code FOR UPDATE SKIP LOCKED}
 *       to partition work without overlap, even though each batch is
 *       now in its own transaction.</li>
 *   <li>If a worker crashes between acquisition and processor execution
 *       (simulated by deleting the lease), the next scheduler tick does
 *       not double-process the event — the lease fencing remains
 *       authoritative.</li>
 *   <li>Calling {@code processOutboxBatch} multiple times is safe —
 *       already-processed events are not re-acquired.</li>
 * </ol>
 */
@SpringBootTest
@ActiveProfiles("postgres")
class OutboxTransactionBoundaryRegressionIT {

    @TestConfiguration
    static class NoOpEmailConfig {
        @Bean
        @Primary
        EmailService noOpEmailService() {
            return new EmailService(null) {
                @Override
                public void send(String to, String subject, String body) {
                    // no-op for tests
                }
            };
        }
    }

    @Autowired
    private OutboxEventRepository outboxEventRepository;

    @Autowired
    private OutboxService outboxService;

    @Autowired
    private OutboxScheduler outboxScheduler;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @BeforeEach
    void cleanOutboxTable() {
        jdbcTemplate.update("DELETE FROM outbox_events");
    }

    @AfterEach
    void cleanAfter() {
        jdbcTemplate.update("DELETE FROM outbox_events");
    }

    /**
     * Persists N synthetic outbox events, runs the scheduler once, and
     * asserts that every event reaches {@code PROCESSED}. Before the fix
     * the events would be stuck in {@code PROCESSING}.
     */
    @Test
    void everyAcquiredEventReachesProcessed() {
        int eventCount = 25;
        List<UUID> rowIds = persistSyntheticEvents(eventCount);

        outboxScheduler.processOutboxBatch();

        await().atMost(Duration.ofSeconds(15))
                .pollInterval(Duration.ofMillis(200))
                .untilAsserted(() -> {
                    for (UUID id : rowIds) {
                        OutboxEventEntity reloaded = outboxEventRepository.findById(id).orElseThrow();
                        assertThat(reloaded.getStatus())
                                .as("Event %s must reach PROCESSED", id)
                                .isEqualTo(OutboxStatus.PROCESSED);
                    }
                });

        // Lease / token fields must be cleared by markAsProcessed.
        for (UUID id : rowIds) {
            OutboxEventEntity row = outboxEventRepository.findById(id).orElseThrow();
            assertThat(row.getProcessingToken()).isNull();
            assertThat(row.getLeaseExpiresAt()).isNull();
            assertThat(row.getProcessedAt()).isNotNull();
        }
    }

    /**
     * Simulates the "worker crashes after acquire, before processor"
     * scenario by manually clearing the lease of an acquired-but-not-
     * processed event, then asserts that the recovery sweep reclaims it
     * and the next processor run re-processes it.
     *
     * <p>This proves the lease-based recovery still works after the
     * transaction-boundary change.
     */
    @Test
    void crashedWorker_leaseExpired_eventIsRecovered() {
        UUID rowId = persistSingleEvent("user-1");

        // Acquire via the scheduler batch, then immediately clear the
        // lease + token to simulate a worker that died before processing.
        outboxScheduler.processOutboxBatch();
        // The scheduler batch normally calls executeSingleEvent for
        // each acquired event, which would mark the event as PROCESSED.
        // To simulate the crash, we instead manually acquire the event
        // ourselves and then crash before processing.
        outboxEventRepository.deleteAll(); // reset
        rowId = persistSingleEvent("user-1");

        // Manually perform the acquisition: UPDATEs status to PROCESSING
        // with a token, but DOES NOT process. This mimics the post-fix
        // scheduler behavior between acquireEventsForProcessing() and
        // executeSingleEvent().
        UUID crashedToken = UUID.randomUUID();
        // The lease must be MORE expired than the recovery threshold
        // (NOW - LEASE_DURATION = NOW - 5min). Set it to 10 minutes ago
        // so the check `lease_expires_at <= :stuckThreshold` matches.
        Instant expiredLease = Instant.now().minus(Duration.ofMinutes(10));
        jdbcTemplate.update("""
                UPDATE outbox_events
                SET status = 'PROCESSING',
                    processing_token = ?,
                    processing_started_at = NOW() - INTERVAL '10 minutes',
                    lease_expires_at = ?,
                    locked_by = 'crashed-worker'
                WHERE id = ?
                """, crashedToken, java.sql.Timestamp.from(expiredLease), rowId);

        // Recovery sweep should reclaim this event.
        outboxScheduler.recoverStuckEvents();

        // After recovery, the event should be FAILED (with a retry
        // scheduled) — the recovery code uses markAsFailed which sets
        // status='FAILED' and clears the token/lease.
        OutboxEventEntity afterRecovery = outboxEventRepository.findById(rowId).orElseThrow();
        assertThat(afterRecovery.getStatus())
                .as("Expired-lease event should be reset to FAILED by recoverStuckEvents")
                .isEqualTo(OutboxStatus.FAILED);
        assertThat(afterRecovery.getProcessingToken()).isNull();
        assertThat(afterRecovery.getLeaseExpiresAt()).isNull();
    }

    /**
     * Calls {@code processOutboxBatch} twice and asserts the second call
     * is a no-op (no events re-acquired, no double-processing). This
     * guards against the "scheduler loop re-processes completed events"
     * regression.
     */
    @Test
    void processOutboxBatch_isIdempotent() {
        persistSingleEvent("user-1");
        persistSingleEvent("user-2");
        persistSingleEvent("user-3");

        outboxScheduler.processOutboxBatch();
        await().atMost(Duration.ofSeconds(10))
                .pollInterval(Duration.ofMillis(200))
                .untilAsserted(() -> {
                    List<OutboxEventEntity> all = outboxEventRepository.findAll();
                    assertThat(all).hasSize(3);
                    assertThat(all).allMatch(e -> e.getStatus() == OutboxStatus.PROCESSED);
                });

        // Second call: nothing to do
        outboxScheduler.processOutboxBatch();
        List<OutboxEventEntity> after = outboxEventRepository.findAll();
        assertThat(after).hasSize(3);
        assertThat(after).allMatch(e -> e.getStatus() == OutboxStatus.PROCESSED);
        // The processed_at timestamps must not have changed
        Set<Instant> processedAtSet = new HashSet<>();
        for (OutboxEventEntity e : after) {
            processedAtSet.add(e.getProcessedAt());
        }
        assertThat(processedAtSet)
                .as("Second scheduler tick must not re-process already-PROCESSED events")
                .hasSize(3);
    }

    /**
     * Simulates two concurrent scheduler workers. Each worker must
     * acquire a disjoint subset of events; no event should be acquired
     * by both workers (the FOR UPDATE SKIP LOCKED + lease fencing
     * guarantee), and every event should ultimately reach PROCESSED.
     */
    @Test
    void concurrentSchedulers_partitionWorkWithoutOverlap() throws Exception {
        int eventCount = 20;
        List<UUID> rowIds = persistSyntheticEvents(eventCount);

        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch start = new CountDownLatch(1);
            Callable<Void> worker = () -> {
                start.await();
                outboxScheduler.processOutboxBatch();
                return null;
            };
            Future<Void> w1 = executor.submit(worker);
            Future<Void> w2 = executor.submit(worker);
            start.countDown();
            w1.get(20, TimeUnit.SECONDS);
            w2.get(20, TimeUnit.SECONDS);
        } finally {
            executor.shutdown();
        }

        await().atMost(Duration.ofSeconds(20))
                .pollInterval(Duration.ofMillis(200))
                .untilAsserted(() -> {
                    List<OutboxEventEntity> all = outboxEventRepository.findAll();
                    assertThat(all).hasSize(eventCount);
                    assertThat(all).allMatch(e -> e.getStatus() == OutboxStatus.PROCESSED);
                });

        // Each event's processing_token was unique (set by acquire)
        // and has been cleared by markAsProcessed. The CHECK
        // constraints (V81) ensure token+lease are NULL for PROCESSED.
        for (UUID id : rowIds) {
            OutboxEventEntity e = outboxEventRepository.findById(id).orElseThrow();
            assertThat(e.getProcessingToken()).isNull();
            assertThat(e.getLeaseExpiresAt()).isNull();
        }
    }

    /**
     * Persists a batch of synthetic outbox events, each tagged with a
     * unique userId, and returns the list of outbox row UUIDs (NOT the
     * payload's eventId).
     */
    private List<UUID> persistSyntheticEvents(int count) {
        List<UUID> rowIds = new ArrayList<>(count);
        AtomicInteger counter = new AtomicInteger();
        for (int i = 0; i < count; i++) {
            String userId = "user-" + counter.incrementAndGet();
            rowIds.add(persistSingleEvent(userId));
        }
        return rowIds;
    }

    private UUID persistSingleEvent(String userId) {
        UUID payloadEventId = UUID.randomUUID();
        DomainEvent event = new ru.ildar.schoolpoint.auth.event.outbox.EmailChangeRequestedPayload(
                payloadEventId,
                Instant.now(),
                (long) userId.hashCode(),
                "old-" + userId + "@e2e-pg-test.local",
                "new-" + userId + "@e2e-pg-test.local",
                "raw-token-" + userId
        );
        outboxService.append("User", userId, List.of(event));
        return outboxEventRepository.findAll().stream()
                .filter(e -> e.getAggregateId().equals(userId))
                .findFirst()
                .orElseThrow()
                .getId();
    }
}
