package ru.ildar.schoolpoint.common.infrastructure.outbox;

/**
 * Thrown when domain event serialization fails.
 * 
 * This is a permanent failure (not retryable) because:
 * - Serialization failure indicates data corruption or schema mismatch
 * - Retrying will not fix the underlying problem
 * - Requires manual intervention (schema fix, data fix)
 */
public class OutboxSerializationException extends RuntimeException {
    
    private final Class<?> eventType;
    private final String eventTypeKey;
    
    public OutboxSerializationException(Class<?> eventType, String eventTypeKey, Throwable cause) {
        super("Failed to serialize event: " + eventType.getSimpleName() + " (type key: " + eventTypeKey + ")", cause);
        this.eventType = eventType;
        this.eventTypeKey = eventTypeKey;
    }
    
    public Class<?> getEventType() {
        return eventType;
    }
    
    public String getEventTypeKey() {
        return eventTypeKey;
    }
}
