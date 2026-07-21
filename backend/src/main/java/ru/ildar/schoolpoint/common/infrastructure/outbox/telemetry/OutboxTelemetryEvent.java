package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

import java.time.Instant;

/**
 * Base class for all outbox telemetry events.
 * 
 * Telemetry events are emitted by the outbox system to signal state transitions.
 * These events are consumed by the telemetry aggregator to update metrics.
 * 
 * This design ensures:
 * - Event-driven telemetry aggregation (no polling)
 * - Zero repository access in metrics layer
 * - Clear separation of concerns
 * - Allocation-minimal hot paths
 */
public abstract class OutboxTelemetryEvent {
    
    private final Instant timestamp;
    
    protected OutboxTelemetryEvent() {
        this.timestamp = Instant.now();
    }
    
    public Instant timestamp() {
        return timestamp;
    }
    
    /**
     * Accepts a visitor for telemetry event processing.
     * This enables type-safe event handling without instanceof checks.
     */
    public abstract void accept(OutboxTelemetryVisitor visitor);
}
