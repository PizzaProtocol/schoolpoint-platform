package ru.ildar.schoolpoint.organization.infrastructure.event.outbox;

/**
 * Outbox message processing status.
 */
public enum OutboxStatus {
    PENDING,
    PROCESSED,
    FAILED
}
