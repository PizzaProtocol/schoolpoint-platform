package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

/**
 * Telemetry event emitted when event processing starts.
 */
public final class EventProcessingStarted extends OutboxTelemetryEvent {
    
    private final String eventType;
    
    public EventProcessingStarted(String eventType) {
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
