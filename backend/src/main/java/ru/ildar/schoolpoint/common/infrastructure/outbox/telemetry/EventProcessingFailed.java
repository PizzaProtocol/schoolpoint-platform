package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

/**
 * Telemetry event emitted when event processing fails.
 */
public final class EventProcessingFailed extends OutboxTelemetryEvent {
    
    private final String eventType;
    private final String failureCategory;
    private final int retryCount;
    
    public EventProcessingFailed(String eventType, String failureCategory, int retryCount) {
        this.eventType = eventType;
        this.failureCategory = failureCategory;
        this.retryCount = retryCount;
    }
    
    public String eventType() {
        return eventType;
    }
    
    public String failureCategory() {
        return failureCategory;
    }
    
    public int retryCount() {
        return retryCount;
    }
    
    @Override
    public void accept(OutboxTelemetryVisitor visitor) {
        visitor.visit(this);
    }
}
