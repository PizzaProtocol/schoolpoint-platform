package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.transaction.annotation.Transactional;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Custom repository implementation using JdbcTemplate for explicit SQL orchestration.
 * Provides production-safe UPDATE ... RETURNING handling with distributed lease ownership.
 *
 * <p>IMPORTANT:
 * This repository bypasses Hibernate Persistence Context intentionally.
 *
 * <p>State transitions are authoritative in SQL and executed through:
 * <ul>
 *   <li>UPDATE ... RETURNING</li>
 *   <li>FOR UPDATE SKIP LOCKED</li>
 *   <li>explicit entity rehydration</li>
 * </ul>
 *
 * <p>Distributed lease ownership model:
 * <ul>
 *   <li>processing_token (UUID) is the sole authoritative fencing token</li>
 *   <li>lease_expires_at (TIMESTAMP) is the authoritative lease timeout</li>
 *   <li>lease_version (BIGINT) provides lease update fencing</li>
 *   <li>locked_by is informational metadata only</li>
 * </ul>
 *
 * <p>Implications:
 * <ul>
 *   <li>JPA-managed entities may become stale after repository operations</li>
 *   <li>Hibernate dirty checking is NOT authoritative here</li>
 *   <li>save()/merge() must NOT be used for state transitions</li>
 * </ul>
 *
 * <p>This repository is intentionally SQL-authoritative to ensure:
 * <ul>
 *   <li>deterministic concurrency behavior</li>
 *   <li>correct distributed lease ownership acquisition</li>
 *   <li>production-safe SKIP LOCKED orchestration</li>
 * </ul>
 */
public class OutboxEventRepositoryImpl implements OutboxEventRepositoryCustom {

    private static final String RETRY_ELIGIBILITY_PREDICATE = """
        (
            status = 'PENDING'
            OR (
                status = 'FAILED'
                AND next_retry_at IS NOT NULL
                AND next_retry_at <= ?
            )
            OR (
                status = 'PROCESSING'
                AND lease_expires_at IS NOT NULL
                AND lease_expires_at <= ?
            )
        )
        """;

    private static final String ACQUIRE_EVENTS_SQL = String.format("""
        WITH candidate_events AS (
            SELECT id FROM outbox_events 
            WHERE %s
            -- id ASC acts as deterministic tie-breaker for equal created_at timestamps
            ORDER BY created_at ASC, id ASC
            LIMIT ?
            FOR UPDATE SKIP LOCKED
        )
        UPDATE outbox_events 
        SET status = 'PROCESSING',
            locked_by = ?,
            processing_started_at = ?,
            processing_token = ?,
            lease_expires_at = ?,
            lease_version = lease_version + 1,
            processed_at = NULL,
            error_message = NULL,
            next_retry_at = NULL
        FROM candidate_events
        WHERE outbox_events.id = candidate_events.id
        RETURNING outbox_events.id,
                   outbox_events.aggregate_type,
                   outbox_events.aggregate_id,
                   outbox_events.event_type,
                   outbox_events.payload,
                   outbox_events.status,
                   outbox_events.created_at,
                   outbox_events.processed_at,
                   outbox_events.processing_started_at,
                   outbox_events.locked_by,
                   outbox_events.error_message,
                   outbox_events.next_retry_at,
                   outbox_events.retry_count,
                   outbox_events.processing_token,
                   outbox_events.lease_expires_at,
                   outbox_events.lease_version,
                   outbox_events.version
        """, RETRY_ELIGIBILITY_PREDICATE);

    private final JdbcTemplate jdbcTemplate;

    /**
     * Reads a column as {@link Instant}.
     *
     * <p>The {@code outbox_events} schema (V77 + V79) declares every temporal
     * column as PostgreSQL {@code timestamp without time zone}. PostgreSQL JDBC
     * 42.7.x explicitly does <strong>not</strong> support
     * {@code ResultSet.getObject(name, Instant.class)} for that type — it only
     * supports that conversion for {@code timestamptz} and throws
     * {@code PSQLException: conversion to class java.time.Instant from timestamp
     * not supported} otherwise.
     *
     * <p>The JDBC-portable and schema-correct path is to read the value as a
     * {@link Timestamp} and call {@link Timestamp#toInstant()}, which interprets
     * the wall-clock time stored in the {@code timestamp} column in the JVM's
     * default time zone and returns the equivalent UTC {@code Instant}. This
     * round-trips symmetrically with the write path used by Hibernate (which
     * binds {@code Instant} fields via {@code Timestamp.from(instant)} using
     * the same JVM default time zone), so no application-level conversion
     * drift is introduced.
     *
     * <p>Using {@link OffsetDateTime} would also work for {@code timestamptz},
     * but it would be a domain-model change for the sake of a driver quirk
     * and would be incorrect for the actual {@code timestamp without time zone}
     * schema. Using {@link java.time.LocalDateTime} would silently drop the
     * zone information that {@code Timestamp#toInstant()} preserves.
     */
    private static Instant readInstant(ResultSet rs, String columnName) throws SQLException {
        Timestamp ts = rs.getTimestamp(columnName);
        return ts == null ? null : ts.toInstant();
    }

    private static final RowMapper<OutboxEventEntity> ROW_MAPPER = (rs, rowNum) -> OutboxEventEntity.rehydrate(
        rs.getObject("id", UUID.class),
        rs.getString("aggregate_type"),
        rs.getString("aggregate_id"),
        rs.getString("event_type"),
        rs.getString("payload"),
        OutboxStatus.valueOf(rs.getString("status")),
        rs.getInt("retry_count"),
        readInstant(rs, "created_at"),
        readInstant(rs, "processing_started_at"),
        readInstant(rs, "processed_at"),
        readInstant(rs, "next_retry_at"),
        rs.getString("error_message"),
        rs.getString("locked_by"),
        rs.getObject("processing_token", UUID.class),
        readInstant(rs, "lease_expires_at"),
        rs.getObject("lease_version", Long.class),
        rs.getObject("version", Long.class)
    );

    public OutboxEventRepositoryImpl(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = Objects.requireNonNull(jdbcTemplate, "jdbcTemplate must not be null");
    }

    @Override
    @Transactional
    public List<OutboxEventEntity> acquireEventsForProcessing(int batchSize, Instant now, String workerId, Duration leaseDuration) {
        Objects.requireNonNull(now, "now must not be null");
        if (batchSize <= 0) {
            throw new IllegalArgumentException("batchSize must be positive");
        }
        if (workerId == null || workerId.isBlank()) {
            throw new IllegalArgumentException("workerId must not be blank");
        }
        if (leaseDuration == null || leaseDuration.isNegative() || leaseDuration.isZero()) {
            throw new IllegalArgumentException("leaseDuration must be positive");
        }

        // Truncate to microseconds for PostgreSQL compatibility
        Instant nowMicros = OutboxTime.truncateToMicros(now);
        Instant leaseExpiresAt = nowMicros.plus(leaseDuration);
        UUID processingToken = UUID.randomUUID();

        return jdbcTemplate.query(ACQUIRE_EVENTS_SQL, ROW_MAPPER, 
            Timestamp.from(nowMicros), 
            Timestamp.from(nowMicros), 
            batchSize, 
            workerId, 
            Timestamp.from(nowMicros), 
            processingToken, 
            Timestamp.from(leaseExpiresAt));
    }
}
