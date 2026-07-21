package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.slf4j.MDC;
import ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry.OutboxTelemetryEvent;

import java.util.UUID;
import java.util.function.Supplier;

/**
 * Structured logging helper for outbox operations.
 * 
 * <p>Provides MDC (Mapped Diagnostic Context) management for consistent
 * structured logging across outbox processing lifecycle.
 * 
 * <p>MDC fields populated:
 * <ul>
 *   <li>eventId - Event UUID</li>
 *   <li>eventType - Event type identifier</li>
 *   <li>workerId - Worker identifier</li>
 *   <li>retryCount - Current retry attempt</li>
 *   <li>ownershipToken - processing_started_at timestamp</li>
 * </ul>
 */
public class OutboxStructuredLogger {

    private static final String MDC_EVENT_ID = "outbox.eventId";
    private static final String MDC_EVENT_TYPE = "outbox.eventType";
    private static final String MDC_WORKER_ID = "outbox.workerId";
    private static final String MDC_RETRY_COUNT = "outbox.retryCount";
    private static final String MDC_OWNERSHIP_TOKEN = "outbox.ownershipToken";

    /**
     * Executes operation with MDC context populated from event.
     * 
     * @param eventId Event UUID
     * @param eventType Event type
     * @param workerId Worker identifier
     * @param retryCount Retry count
     * @param ownershipToken processing_started_at timestamp
     * @param operation Operation to execute
     */
    public static void withContext(UUID eventId, String eventType, String workerId, 
                                   int retryCount, Long ownershipToken, Runnable operation) {
        try {
            putContext(eventId, eventType, workerId, retryCount, ownershipToken);
            operation.run();
        } finally {
            clearContext();
        }
    }

    /**
     * Executes operation with MDC context populated from event, returning result.
     * 
     * @param eventId Event UUID
     * @param eventType Event type
     * @param workerId Worker identifier
     * @param retryCount Retry count
     * @param ownershipToken processing_started_at timestamp
     * @param operation Operation to execute
     * @param <T> Return type
     * @return Operation result
     */
    public static <T> T withContext(UUID eventId, String eventType, String workerId,
                                    int retryCount, Long ownershipToken, Supplier<T> operation) {
        try {
            putContext(eventId, eventType, workerId, retryCount, ownershipToken);
            return operation.get();
        } finally {
            clearContext();
        }
    }

    /**
     * Executes operation with MDC context populated from OutboxEventEntity.
     * 
     * @param event Outbox event entity
     * @param operation Operation to execute
     */
    public static void withEventContext(OutboxEventEntity event, Runnable operation) {
        withContext(
            event.getId(),
            event.getEventType(),
            event.getLockedBy(),
            event.getRetryCount(),
            event.getProcessingToken() != null ? event.getProcessingToken().getMostSignificantBits() : null,
            operation
        );
    }

    /**
     * Executes operation with minimal MDC context (eventId and eventType only).
     * 
     * @param eventId Event UUID
     * @param eventType Event type
     * @param operation Operation to execute
     */
    public static void withMinimalContext(UUID eventId, String eventType, Runnable operation) {
        try {
            MDC.put(MDC_EVENT_ID, eventId != null ? eventId.toString() : "unknown");
            MDC.put(MDC_EVENT_TYPE, eventType != null ? eventType : "unknown");
            operation.run();
        } finally {
            clearContext();
        }
    }

    private static void putContext(UUID eventId, String eventType, String workerId,
                                   int retryCount, Long ownershipToken) {
        MDC.put(MDC_EVENT_ID, eventId != null ? eventId.toString() : "unknown");
        MDC.put(MDC_EVENT_TYPE, eventType != null ? eventType : "unknown");
        MDC.put(MDC_WORKER_ID, workerId != null ? workerId : "unknown");
        MDC.put(MDC_RETRY_COUNT, String.valueOf(retryCount));
        MDC.put(MDC_OWNERSHIP_TOKEN, ownershipToken != null ? String.valueOf(ownershipToken) : "none");
    }

    private static void clearContext() {
        MDC.remove(MDC_EVENT_ID);
        MDC.remove(MDC_EVENT_TYPE);
        MDC.remove(MDC_WORKER_ID);
        MDC.remove(MDC_RETRY_COUNT);
        MDC.remove(MDC_OWNERSHIP_TOKEN);
    }
}
