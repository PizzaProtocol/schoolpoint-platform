package ru.ildar.schoolpoint.organization.domain.event;

import java.time.Instant;

/**
 * Base interface for domain events.
 *
 * <p>CRITICAL: Domain events are published by aggregates at transaction boundary.
 * They represent something that happened in the domain that other parts of the system
 * may be interested in.
 *
 * <p>Design principles:
 * - Immutable
 * - Self-describing
 * - Contains all necessary context
 * - No infrastructure dependencies
 */
public interface DomainEvent {

    /**
     * Get the event type.
     * Used for routing and serialization.
     */
    String eventType();

    /**
     * Get the timestamp when the event occurred.
     */
    Instant occurredAt();

    /**
     * Get the aggregate ID that generated this event.
     */
    Long aggregateId();
}
