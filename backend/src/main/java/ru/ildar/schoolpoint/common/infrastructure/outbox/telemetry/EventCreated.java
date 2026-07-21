package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

/**
 * Telemetry event emitted when an outbox event is created.
 */
public final class EventCreated extends OutboxTelemetryEvent {
    
    private final String eventType;
    private final String aggregateType;
    
    public EventCreated(String eventType, String aggregateType) {
        this.eventType = eventType;
        this.aggregateType = aggregateType;
    }
    
    public String eventType() {
        return eventType;
    }
    
    public String aggregateType() {
        return aggregateType;
    }
    
    @Override
    public void accept(OutboxTelemetryVisitor visitor) {
        visitor.visit(this);
    }
}
