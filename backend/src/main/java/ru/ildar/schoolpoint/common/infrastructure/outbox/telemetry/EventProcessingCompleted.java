package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

/**
 * Telemetry event emitted when event processing completes successfully.
 */
public final class EventProcessingCompleted extends OutboxTelemetryEvent {
    
    private final String eventType;
    private final long processingDurationMillis;
    
    public EventProcessingCompleted(String eventType, long processingDurationMillis) {
        this.eventType = eventType;
        this.processingDurationMillis = processingDurationMillis;
    }
    
    public String eventType() {
        return eventType;
    }
    
    public long processingDurationMillis() {
        return processingDurationMillis;
    }
    
    @Override
    public void accept(OutboxTelemetryVisitor visitor) {
        visitor.visit(this);
    }
}
