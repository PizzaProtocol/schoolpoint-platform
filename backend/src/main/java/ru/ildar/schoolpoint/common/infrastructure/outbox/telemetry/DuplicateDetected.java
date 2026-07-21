package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

/**
 * Telemetry event emitted when a duplicate event is detected.
 */
public final class DuplicateDetected extends OutboxTelemetryEvent {
    
    private final String eventType;
    
    public DuplicateDetected(String eventType) {
        this.eventType = eventType;
    }
    
    public String eventType() {
        return eventType;
    }
    
    @Override
    public void accept(OutboxTelemetryVisitor visitor) {
        visitor.visit(this);
    }
}
