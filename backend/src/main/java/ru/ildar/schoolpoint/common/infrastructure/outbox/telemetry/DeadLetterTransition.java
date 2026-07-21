package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

/**
 * Telemetry event emitted when an event transitions to dead-letter.
 */
public final class DeadLetterTransition extends OutboxTelemetryEvent {
    
    private final String eventType;
    private final int retryCount;
    private final String failureCategory;
    
    public DeadLetterTransition(String eventType, int retryCount, String failureCategory) {
        this.eventType = eventType;
        this.retryCount = retryCount;
        this.failureCategory = failureCategory;
    }
    
    public String eventType() {
        return eventType;
    }
    
    public int retryCount() {
        return retryCount;
    }
    
    public String failureCategory() {
        return failureCategory;
    }
    
    @Override
    public void accept(OutboxTelemetryVisitor visitor) {
        visitor.visit(this);
    }
}
