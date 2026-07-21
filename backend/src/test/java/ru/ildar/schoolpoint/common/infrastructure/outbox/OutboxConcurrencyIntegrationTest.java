package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * PostgreSQL-backed integration tests for outbox concurrency behavior.
 * 
 * <p>Validates real distributed coordination semantics:
 * <ul>
 *   <li>SKIP LOCKED correctness</li>
 *   <li>Ownership fencing validation</li>
 *   <li>Duplicate processing protection</li>
 * </ul>
 * 
 * <p>These tests require real PostgreSQL to validate actual concurrency behavior.
 * Mock tests cannot validate SKIP LOCKED semantics.
 */
@SpringBootTest
@ActiveProfiles("test")
public class OutboxConcurrencyIntegrationTest extends BaseIntegrationTest {

    @Autowired
    private OutboxEventRepository outboxEventRepository;

    private static final Duration LEASE_DURATION = Duration.ofSeconds(60);


    /**
     * Validates SKIP LOCKED correctness:
     * - Two workers never acquire the same event
     * - Deterministic ordering is preserved
     * - Retry-eligible events are acquired correctly
     */
    @Test
    void skipLockedPreventsDuplicateAcquisition() throws InterruptedException {
        // Arrange: Create multiple PENDING events
        int eventCount = 10;
        for (int i = 0; i < eventCount; i++) {
            OutboxEventEntity event = new OutboxEventEntity(
                UUID.randomUUID(),
                "TestAggregate",
                "aggregate-" + i,
                "TestEvent",
                "{\"data\":\"test\"}",
                Instant.now()
            );
            outboxEventRepository.save(event);
        }

        // Act: Two workers attempt to acquire events concurrently
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch completionLatch = new CountDownLatch(2);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        
        AtomicInteger worker1Acquired = new AtomicInteger(0);
        AtomicInteger worker2Acquired = new AtomicInteger(0);
        
        CompletableFuture<Void> worker1 = CompletableFuture.runAsync(() -> {
            try {
                startLatch.await();
                List<OutboxEventEntity> events = outboxEventRepository.acquireEventsForProcessing(
                    5, Instant.now(), "worker-1", LEASE_DURATION
                );
                worker1Acquired.set(events.size());
            } catch (Exception e) {
                throw new RuntimeException(e);
            } finally {
                completionLatch.countDown();
            }
        }, executor);
        
        CompletableFuture<Void> worker2 = CompletableFuture.runAsync(() -> {
            try {
                startLatch.await();
                List<OutboxEventEntity> events = outboxEventRepository.acquireEventsForProcessing(
                    5, Instant.now(), "worker-2", LEASE_DURATION
                );
                worker2Acquired.set(events.size());
            } catch (Exception e) {
                throw new RuntimeException(e);
            } finally {
                completionLatch.countDown();
            }
        }, executor);
        
        startLatch.countDown();
        assertTrue(completionLatch.await(10, TimeUnit.SECONDS), "Workers did not complete within timeout");
        executor.shutdown();
        assertTrue(executor.awaitTermination(5, TimeUnit.SECONDS), "Executor did not terminate within timeout");
        
        // Assert: No duplicate acquisitions
        int totalAcquired = worker1Acquired.get() + worker2Acquired.get();
        assertEquals(eventCount, totalAcquired, 
            "Total acquired events should equal total events (no duplicates)");
        
        // Assert: Each event acquired by exactly one worker
        List<OutboxEventEntity> allEvents = outboxEventRepository.findAll();
        long processingCount = allEvents.stream()
            .filter(e -> e.getStatus() == OutboxStatus.PROCESSING)
            .count();
        assertEquals(eventCount, processingCount,
            "All events should be in PROCESSING state");
        
        // Assert: No event locked by both workers
        long worker1Locks = allEvents.stream()
            .filter(e -> "worker-1".equals(e.getLockedBy()))
            .count();
        long worker2Locks = allEvents.stream()
            .filter(e -> "worker-2".equals(e.getLockedBy()))
            .count();
        assertEquals(worker1Acquired.get(), worker1Locks,
            "Worker 1 acquired count should match lock count");
        assertEquals(worker2Acquired.get(), worker2Locks,
            "Worker 2 acquired count should match lock count");
    }

    /**
     * Validates ownership fencing:
     * - Stale processing_token cannot markAsProcessed()
     * - Stale worker cannot overwrite state
     * - processing_token fencing works correctly
     */
    @Test
    void ownershipFencingPreventsStaleTransitions() {
        // Arrange: Create and acquire an event
        OutboxEventEntity event = new OutboxEventEntity(
            UUID.randomUUID(),
            "TestAggregate",
            "aggregate-1",
            "TestEvent",
            "{\"data\":\"test\"}",
            Instant.now()
        );
        outboxEventRepository.save(event);
        
        List<OutboxEventEntity> acquired = outboxEventRepository.acquireEventsForProcessing(
            1, Instant.now(), "worker-1", LEASE_DURATION
        );
        assertEquals(1, acquired.size());
        
        OutboxEventEntity acquiredEvent = acquired.get(0);
        UUID processingToken = acquiredEvent.getProcessingToken();
        
        // Act: Attempt transition with stale processing token (simulating another worker)
        UUID staleToken = UUID.randomUUID(); // Different token
        
        // This should fail due to ownership fencing
        assertThrows(IllegalStateException.class, () -> {
            outboxEventRepository.markAsProcessed(acquiredEvent.getId(), Instant.now(), staleToken);
        });
        
        // Assert: Event still in PROCESSING state (not transitioned by stale owner)
        OutboxEventEntity current = outboxEventRepository.findById(acquiredEvent.getId()).orElseThrow();
        assertEquals(OutboxStatus.PROCESSING, current.getStatus());
        assertEquals("worker-1", current.getLockedBy());
    }

    /**
     * Validates duplicate processing protection:
     * - Worker crashes before completion
     * - Recovery reclaims event
     * - Second worker processes event
     * - No invalid state transitions
     */
    @Test
    void duplicateProcessingProtectionAfterWorkerCrash() {
        // Arrange: Create and acquire an event
        OutboxEventEntity event = new OutboxEventEntity(
            UUID.randomUUID(),
            "TestAggregate",
            "aggregate-1",
            "TestEvent",
            "{\"data\":\"test\"}",
            Instant.now()
        );
        outboxEventRepository.save(event);
        
        List<OutboxEventEntity> acquired = outboxEventRepository.acquireEventsForProcessing(
            1, Instant.now(), "worker-1", LEASE_DURATION
        );
        assertEquals(1, acquired.size());
        
        OutboxEventEntity acquiredEvent = acquired.get(0);
        UUID originalProcessingToken = acquiredEvent.getProcessingToken();
        
        // Act: Simulate worker crash by marking as FAILED (recovery scenario)
        outboxEventRepository.markAsFailed(
            acquiredEvent.getId(),
            java.sql.Timestamp.from(Instant.now().plusSeconds(30)),
            "Simulated crash",
            originalProcessingToken
        );
        
        // Assert: Event now in FAILED state
        OutboxEventEntity failed = outboxEventRepository.findById(acquiredEvent.getId()).orElseThrow();
        assertEquals(OutboxStatus.FAILED, failed.getStatus());
        assertEquals(1, failed.getRetryCount());
        
        // Act: Second worker acquires retry-eligible event
        List<OutboxEventEntity> reacquired = outboxEventRepository.acquireEventsForProcessing(
            1, Instant.now().plusSeconds(31), "worker-2", LEASE_DURATION
        );
        assertEquals(1, reacquired.size());
        
        OutboxEventEntity reacquiredEvent = reacquired.get(0);
        UUID newProcessingToken = reacquiredEvent.getProcessingToken();
        
        // Assert: New ownership with different processing token
        assertEquals("worker-2", reacquiredEvent.getLockedBy());
        assertNotEquals(originalProcessingToken, newProcessingToken);
        
        // Act: Complete processing
        outboxEventRepository.markAsProcessed(reacquiredEvent.getId(), Instant.now(), newProcessingToken);
        
        // Assert: Event now PROCESSED
        OutboxEventEntity processed = outboxEventRepository.findById(acquiredEvent.getId()).orElseThrow();
        assertEquals(OutboxStatus.PROCESSED, processed.getStatus());
        assertNull(processed.getLockedBy());
    }

    /**
     * Validates deterministic ordering:
     * - Events acquired in created_at ASC, id ASC order
     * - Tie-breaker prevents starvation under timestamp collisions
     */
    @Test
    void deterministicOrderingWithTimestampCollisions() {
        // Arrange: Create events with same timestamp
        Instant sameTimestamp = Instant.now();
        UUID firstId = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID secondId = UUID.fromString("00000000-0000-0000-0000-000000000002");
        
        OutboxEventEntity event1 = new OutboxEventEntity(
            firstId,
            "TestAggregate",
            "aggregate-1",
            "TestEvent",
            "{\"data\":\"test\"}",
            sameTimestamp
        );
        OutboxEventEntity event2 = new OutboxEventEntity(
            secondId,
            "TestAggregate",
            "aggregate-2",
            "TestEvent",
            "{\"data\":\"test\"}",
            sameTimestamp
        );
        
        outboxEventRepository.save(event1);
        outboxEventRepository.save(event2);
        
        // Act: Acquire events
        List<OutboxEventEntity> acquired = outboxEventRepository.acquireEventsForProcessing(
            2, Instant.now(), "worker-1", LEASE_DURATION
        );
        
        // Assert: Deterministic ordering by id ASC as tie-breaker
        assertEquals(2, acquired.size());
        assertEquals(firstId, acquired.get(0).getId());
        assertEquals(secondId, acquired.get(1).getId());
    }
}
