package ru.ildar.schoolpoint.common.infrastructure.outbox;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.sql.PreparedStatement;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Verifies that {@link OutboxEventRepositoryImpl#acquireEventsForProcessing}
 * can read all temporal columns defined as PostgreSQL
 * {@code timestamp without time zone} into the entity's {@link Instant} fields
 * without hitting the PostgreSQL JDBC limitation
 * {@code "conversion to class java.time.Instant from timestamp not supported"}.
 *
 * <p>The schema (V77 + V79) declares every outbox timestamp column as
 * {@code timestamp without time zone}. PostgreSQL JDBC 42.7.x only supports
 * {@code getObject(name, Instant.class)} for {@code timestamptz} columns, so
 * the repository's row mapper must use the {@code Timestamp#toInstant()}
 * path. This test exercises the raw-JDBC acquisition path (which the JSONB
 * IT does not cover) and asserts that every populated timestamp survives the
 * round-trip.
 */
@SpringBootTest
@ActiveProfiles("postgres")
class OutboxEventRepositoryInstantMappingIT {

    @Autowired
    private OutboxEventRepository outboxEventRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    private static final String WORKER_ID = "worker-instant-it";

    @BeforeEach
    void cleanOutboxTable() {
        jdbcTemplate.update("DELETE FROM outbox_events");
    }

    @AfterEach
    void cleanAfter() {
        jdbcTemplate.update("DELETE FROM outbox_events");
    }

    /**
     * Inserts a row with every temporal column populated and then runs
     * {@code acquireEventsForProcessing}. The acquisition path uses raw
     * JdbcTemplate (not JPA), so it is the only code path that triggers the
     * {@code timestamp -> Instant} conversion error. Asserts that the row is
     * acquired and that every populated {@code Instant} field is recovered
     * within a 1-second tolerance (PostgreSQL stores microseconds, JVM
     * {@code Instant} stores nanoseconds, and {@code Timestamp#toInstant()}
     * preserves microsecond precision).
     *
     * <p>Note: the {@code ACQUIRE_EVENTS_SQL} UPDATE statement intentionally
     * overwrites {@code processing_started_at} and {@code lease_expires_at}
     * with the worker-supplied {@code now} and {@code now + leaseDuration}
     * values, and resets {@code processed_at} / {@code next_retry_at} to
     * NULL. The test therefore asserts the post-acquisition state of those
     * columns, not the pre-insert values.
     */
    @Test
    void acquireEventsForProcessing_readsAllTimestampsAsInstants() throws Exception {
        UUID id = UUID.randomUUID();
        Instant createdAt = Instant.parse("2024-06-01T12:00:00Z");
        Instant processingStartedAt = Instant.parse("2024-06-01T12:00:01Z");
        Instant leaseExpiresAt = createdAt.plus(Duration.ofMinutes(5));

        String json = "{\"eventId\":\"" + id + "\",\"userId\":1,\"newEmail\":\"x@y.local\",\"token\":\"t\"}";

        try (var connection = jdbcTemplate.getDataSource().getConnection();
             PreparedStatement ps = connection.prepareStatement("""
                     INSERT INTO outbox_events (
                         id, aggregate_type, aggregate_id, event_type, payload,
                         status, retry_count, created_at,
                         processing_started_at, processed_at, next_retry_at,
                         error_message, locked_by, processing_token,
                         lease_expires_at, lease_version, version
                     ) VALUES (?, ?, ?, ?, ?::jsonb, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                     """)) {
            int i = 1;
            ps.setObject(i++, id);
            ps.setString(i++, "User");
            ps.setString(i++, "1");
            ps.setString(i++, "EmailChangeRequestedPayload.v1");
            ps.setString(i++, json);
            ps.setString(i++, "PENDING");
            ps.setInt(i++, 0);
            ps.setTimestamp(i++, Timestamp.from(createdAt));
            ps.setTimestamp(i++, Timestamp.from(processingStartedAt));
            ps.setNull(i++, java.sql.Types.TIMESTAMP);
            ps.setNull(i++, java.sql.Types.TIMESTAMP);
            ps.setNull(i++, java.sql.Types.VARCHAR);
            ps.setNull(i++, java.sql.Types.VARCHAR);
            ps.setNull(i++, java.sql.Types.OTHER);
            ps.setTimestamp(i++, Timestamp.from(leaseExpiresAt));
            ps.setLong(i++, 0L);
            ps.setLong(i++, 0L);
            assertThat(ps.executeUpdate()).isEqualTo(1);
        }

        // Raw-JDBC acquisition path. Before the fix this throws
        // PSQLException: conversion to class java.time.Instant from timestamp
        // not supported at the first Instant column.
        Instant nowBefore = Instant.now();
        List<OutboxEventEntity> acquired = outboxEventRepository.acquireEventsForProcessing(
                10, nowBefore, WORKER_ID, Duration.ofMinutes(5));
        Instant nowAfter = Instant.now();

        assertThat(acquired).hasSize(1);
        OutboxEventEntity event = acquired.get(0);

        assertThat(event.getId()).isEqualTo(id);
        assertThat(event.getStatus()).isEqualTo(OutboxStatus.PROCESSING);
        assertThat(event.getEventType()).isEqualTo("EmailChangeRequestedPayload.v1");

        // created_at is not touched by ACQUIRE_EVENTS_SQL, so it must
        // round-trip exactly.
        assertInstantCloseTo(event.getCreatedAt(), createdAt);

        // processing_started_at and lease_expires_at are overwritten by
        // the acquisition UPDATE; they must reflect the worker-supplied
        // 'now' and 'now + leaseDuration' values.
        assertInstantBetween(event.getProcessingStartedAt(), nowBefore, nowAfter);
        assertInstantBetween(
                event.getLeaseExpiresAt(),
                nowBefore.plus(Duration.ofMinutes(5)),
                nowAfter.plus(Duration.ofMinutes(5)));

        // Nullable timestamps are reset to NULL by the acquisition UPDATE.
        assertThat(event.getProcessedAt()).isNull();
        assertThat(event.getNextRetryAt()).isNull();

        // Defensive: payload must still parse and the new columns must also
        // be readable (this is the JSONB fix regression guard).
        var parsed = objectMapper.readTree(event.getPayload());
        assertThat(parsed.get("newEmail").asText()).isEqualTo("x@y.local");
        assertThat(parsed.get("token").asText()).isEqualTo("t");
        assertThat(event.getLeaseVersion()).isNotNull();
        assertThat(event.getVersion()).isNotNull();
    }

    /**
     * Asserts that two {@link Instant} values are within 1 second of each
     * other, which is the practical bound for microsecond-precision
     * PostgreSQL columns converted via {@code Timestamp#toInstant()}.
     */
    private static void assertInstantCloseTo(Instant actual, Instant expected) {
        assertThat(actual)
                .as("Instant round-trip should preserve value within 1 second")
                .isNotNull();
        Duration delta = Duration.between(expected, actual).abs();
        assertThat(delta)
                .as("Instant %s should be within 1s of expected %s (delta=%s)", actual, expected, delta)
                .isLessThan(Duration.ofSeconds(1));
    }

    /**
     * Asserts that an {@link Instant} value lies in the closed interval
     * {@code [low, high]}. Used to validate values that are written by the
     * acquisition UPDATE to a worker-supplied time.
     */
    private static void assertInstantBetween(Instant actual, Instant low, Instant high) {
        assertThat(actual)
                .as("Acquired timestamp should lie within [%s, %s]", low, high)
                .isNotNull();
        assertThat(actual)
                .as("Acquired timestamp %s should be >= %s", actual, low)
                .isAfterOrEqualTo(low);
        assertThat(actual)
                .as("Acquired timestamp %s should be <= %s", actual, high)
                .isBeforeOrEqualTo(high);
    }
}
