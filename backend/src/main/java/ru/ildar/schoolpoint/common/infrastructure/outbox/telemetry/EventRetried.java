package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

/**
 * Telemetry event emitted when an event is retried.
 */
public final class EventRetried extends OutboxTelemetryEvent {
    
    private final String eventType;
    private final int retryCount;
    
    public EventRetried(String eventType, int retryCount) {
        this.eventType = eventType;
        this.retryCount = retryCount;
    }
    
    public String eventType() {
        return eventType;
    }
    
    public int retryCount() {
        return retryCount;
    }
    
    @Override
    public void accept(OutboxTelemetryVisitor visitor) {
        visitor.visit(this);
    }
}
