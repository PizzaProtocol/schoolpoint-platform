package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

/**
 * Interface for publishing telemetry events.
 * 
 * This abstraction allows the outbox system to emit telemetry without
 * depending on the specific aggregation implementation.
 */
public interface OutboxTelemetryPublisher {
    
    void publish(OutboxTelemetryEvent event);
}
