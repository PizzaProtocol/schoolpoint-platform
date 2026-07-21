package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * PostgreSQL-backed integration tests for outbox recovery behavior under Distributed Leases.
 */
@SpringBootTest
@ActiveProfiles("test")
public class OutboxRecoveryIntegrationTest extends BaseIntegrationTest {

    @Autowired
    private OutboxEventRepository outboxEventRepository;

    @Autowired
    private OutboxStartupRecovery startupRecovery;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private static final Duration LEASE_DURATION = Duration.ofSeconds(60);

    /**
     * Validates startup recovery sweeps via outbox lease constraints.
     */
    @Test
    @Transactional
    void startupRecoveryReclaimsStaleProcessingEvents() {
        // Arrange: Эмулируем упавшие воркеры через вставку протухшей аренды (lease_expires_at в прошлом)
        Instant now = Instant.now();
        Instant staleTimestamp = now.minusSeconds(300); // Аренда истекла 5 минут назад
        
        UUID event1Id = UUID.randomUUID();
        UUID event2Id = UUID.randomUUID();
        
        jdbcTemplate.update(
            "INSERT INTO outbox_events (id, aggregate_type, aggregate_id, event_type, payload, status, " +
            "retry_count, created_at, processing_started_at, locked_by, processing_token, lease_expires_at, lease_version) " +
            "VALUES (?, 'TestAggregate', 'aggregate-1', 'TestEvent', '{\"data\":\"test\"}', 'PROCESSING', 0, ?, ?, 'worker-crashed-1', ?, ?, 1)",
            event1Id, staleTimestamp, staleTimestamp, UUID.randomUUID(), staleTimestamp
        );
        
        jdbcTemplate.update(
            "INSERT INTO outbox_events (id, aggregate_type, aggregate_id, event_type, payload, status, " +
            "retry_count, created_at, processing_started_at, locked_by, processing_token, lease_expires_at, lease_version) " +
            "VALUES (?, 'TestAggregate', 'aggregate-2', 'TestEvent', '{\"data\":\"test\"}', 'PROCESSING', 2, ?, ?, 'worker-crashed-2', ?, ?, 1)",
            event2Id, staleTimestamp, staleTimestamp, UUID.randomUUID(), staleTimestamp
        );
        
        // Act: Запускаем пакетный Startup Sweep восстановления зависших событий
        startupRecovery.recoverStuckEventsOnStartup();
        
        // Assert: Оба события переведены в FAILED, счетчики инкрементированы, токены сброшены
        OutboxEventEntity recovered1 = outboxEventRepository.findById(event1Id).orElseThrow();
        assertEquals(OutboxStatus.FAILED, recovered1.getStatus());
        assertEquals(1, recovered1.getRetryCount());
        assertNotNull(recovered1.getNextRetryAt());
        assertNull(recovered1.getLockedBy());
        assertNull(recovered1.getProcessingToken());
        
        OutboxEventEntity recovered2 = outboxEventRepository.findById(event2Id).orElseThrow();
        assertEquals(OutboxStatus.FAILED, recovered2.getStatus());
        assertEquals(3, recovered2.getRetryCount());
        assertNotNull(recovered2.getNextRetryAt());
        assertNull(recovered2.getLockedBy());
        assertNull(recovered2.getProcessingToken());
    }

    /**
     * Validates handling of a malformed JSON payload.
     */
    @Test
    @Transactional
    void poisonEventHandlingWithMalformedJson() {
        // Arrange: Создаем событие через чистый конструктор Pure State
        UUID eventId = UUID.randomUUID();
        OutboxEventEntity poisonEvent = new OutboxEventEntity(
            eventId,
            "TestAggregate",
            "aggregate-1",
            "TestEvent",
            "{invalid json payload", // Поврежденный JSON
            Instant.now()
        );
        outboxEventRepository.save(poisonEvent);
        
        // Act: Передаем 4 необходимых аргумента, включая TTL аренды
        List<OutboxEventEntity> acquired = outboxEventRepository.acquireEventsForProcessing(
            1, Instant.now(), "worker-1", LEASE_DURATION
        );
        assertFalse(acquired.isEmpty(), "Event should be acquired");
        OutboxEventEntity acquiredEvent = acquired.getFirst(); // Java 21 .getFirst()
        
        // Имитируем сбой десериализации (markAsFailed напрямую по ID без старого ProcessingOwnership)
        outboxEventRepository.markAsFailed(
            acquiredEvent.getId(),
            java.sql.Timestamp.from(Instant.now().plusSeconds(30)),
            "JsonProcessingException: Unexpected character",
            acquiredEvent.getProcessingToken()
        );
        
        // Assert: Проверяем фиксацию сбоя
        OutboxEventEntity failed = outboxEventRepository.findById(poisonEvent.getId()).orElseThrow();
        assertEquals(OutboxStatus.FAILED, failed.getStatus());
        assertEquals(1, failed.getRetryCount());
    }

    /**
     * Validates that only events older than the threshold are recovered.
     */
    @Test
    @Transactional
    void recoveryTimingThreshold() {
        // Arrange: Одно событие протухло, у второго аренда активна еще 5 минут
        Instant now = Instant.now();
        Instant staleTimestamp = now.minusSeconds(300);
        Instant recentTimestamp = now.plusSeconds(300); 
        
        UUID staleEventId = UUID.randomUUID();
        UUID recentEventId = UUID.randomUUID();
        
        jdbcTemplate.update(
            "INSERT INTO outbox_events (id, aggregate_type, aggregate_id, event_type, payload, status, " +
            "retry_count, created_at, processing_started_at, locked_by, processing_token, lease_expires_at, lease_version) " +
            "VALUES (?, 'TestAggregate', 'aggregate-1', 'TestEvent', '{\"data\":\"test\"}', 'PROCESSING', 0, ?, ?, 'worker-crashed', ?, ?, 1)",
            staleEventId, staleTimestamp, staleTimestamp, UUID.randomUUID(), staleTimestamp
        );
        
        jdbcTemplate.update(
            "INSERT INTO outbox_events (id, aggregate_type, aggregate_id, event_type, payload, status, " +
            "retry_count, created_at, processing_started_at, locked_by, processing_token, lease_expires_at, lease_version) " +
            "VALUES (?, 'TestAggregate', 'aggregate-2', 'TestEvent', '{\"data\":\"test\"}', 'PROCESSING', 0, ?, ?, 'worker-active', ?, ?, 1)",
            recentEventId, staleTimestamp, now, UUID.randomUUID(), recentTimestamp
        );
        
        // Act: Запускаем стартовый sweep
        startupRecovery.recoverStuckEventsOnStartup();
        
        // Assert: Протухшее событие сброшено в FAILED
        OutboxEventEntity recovered = outboxEventRepository.findById(staleEventId).orElseThrow();
        assertEquals(OutboxStatus.FAILED, recovered.getStatus());
        
        // Assert: Активное событие не тронуто
        OutboxEventEntity stillProcessing = outboxEventRepository.findById(recentEventId).orElseThrow();
        assertEquals(OutboxStatus.PROCESSING, stillProcessing.getStatus());
        assertEquals("worker-active", stillProcessing.getLockedBy());
    }

    /**
     * Validates manual Dead-Letter transitions via repository.
     */
    @Test
    @Transactional
    void retryExhaustionLeadsToDeadLetter() {
        // Arrange: Создаем событие, исчерпавшее попытки
        UUID eventId = UUID.randomUUID();
        jdbcTemplate.update(
            "INSERT INTO outbox_events (id, aggregate_type, aggregate_id, event_type, payload, status, " +
            "retry_count, created_at, next_retry_at, lease_version) " +
            "VALUES (?, 'TestAggregate', 'aggregate-1', 'TestEvent', '{\"data\":\"test\"}', 'FAILED', 5, ?, ?, 1)",
            eventId, Instant.now(), Instant.now().minusSeconds(10)
        );
        
        // Act: Вызываем markAsDead напрямую по ID
        outboxEventRepository.markAsDead(eventId, "Max retries exceeded");
        
        // Assert: Запись перешла в DEAD
        OutboxEventEntity dead = outboxEventRepository.findById(eventId).orElseThrow();
        assertEquals(OutboxStatus.DEAD, dead.getStatus());
        assertEquals(5, dead.getRetryCount());
        assertNotNull(dead.getErrorMessage());
        assertNull(dead.getLockedBy());
    }
}
