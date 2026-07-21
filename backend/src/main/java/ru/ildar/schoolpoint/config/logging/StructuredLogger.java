package ru.ildar.schoolpoint.config.logging;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.spi.LoggingEventBuilder;
import org.springframework.stereotype.Component;

/**
 * Convenience wrapper for structured, consistent logging.
 * Automatically applies the correct Marker and log level for each category.
 *
 * Usage:
 * <pre>
 * {@literal @}RequiredArgsConstructor
 * public class UserService {
 *     private final StructuredLogger structuredLog;
 *
 *     public void createUser(CreateUserCommand cmd) {
 *         structuredLog.businessEvent(LogEvent.USER_CREATED, "userId", user.getId());
 *     }
 * }
 * </pre>
 *
 * Direct {@code log.atInfo()} usage is still allowed and encouraged for one-off logs.
 * This wrapper is for domain events that benefit from consistent formatting.
 */
@Component
public class StructuredLogger {

    private final Logger log = LoggerFactory.getLogger(StructuredLogger.class);

    // ── Security events ───────────────────────────────────

    public void securityEvent(LogEvent event, Object... keyValues) {
        logEventAtInfo(LogMarkers.SECURITY, event, keyValues);
    }

    public void securityWarning(LogEvent event, Object... keyValues) {
        logEventAtWarn(LogMarkers.SECURITY, event, keyValues);
    }

    // ── Business events ───────────────────────────────────

    public void businessEvent(LogEvent event, Object... keyValues) {
        logEventAtInfo(LogMarkers.BUSINESS, event, keyValues);
    }

    public void businessWarning(LogEvent event, Object... keyValues) {
        logEventAtWarn(LogMarkers.BUSINESS, event, keyValues);
    }

    // ── API events ────────────────────────────────────────

    public void apiEvent(LogEvent event, Object... keyValues) {
        logEventAtInfo(LogMarkers.API, event, keyValues);
    }

    // ── Database events ───────────────────────────────────

    public void dbEvent(LogEvent event, Object... keyValues) {
        logEventAtInfo(LogMarkers.DATABASE, event, keyValues);
    }

    public void dbWarning(LogEvent event, Object... keyValues) {
        logEventAtWarn(LogMarkers.DATABASE, event, keyValues);
    }

    // ── Performance ───────────────────────────────────────

    public void slowOperation(LogEvent event, long durationMs, Object... keyValues) {
        LoggingEventBuilder builder = log.atWarn()
            .addMarker(LogMarkers.SLOW)
            .addKeyValue("event", event)
            .addKeyValue("durationMs", durationMs);
        addKeyValuePairs(builder, keyValues);
        builder.log(event.getDefaultMessage());
    }

    // ── Internal helpers ──────────────────────────────────

    private void logEventAtInfo(org.slf4j.Marker marker, LogEvent event, Object... keyValues) {
        LoggingEventBuilder builder = log.atInfo()
            .addMarker(marker)
            .addKeyValue("event", event);
        addKeyValuePairs(builder, keyValues);
        builder.log(event.getDefaultMessage());
    }

    private void logEventAtWarn(org.slf4j.Marker marker, LogEvent event, Object... keyValues) {
        LoggingEventBuilder builder = log.atWarn()
            .addMarker(marker)
            .addKeyValue("event", event);
        addKeyValuePairs(builder, keyValues);
        builder.log(event.getDefaultMessage());
    }

    private static void addKeyValuePairs(LoggingEventBuilder builder, Object... keyValues) {
        for (int i = 0; i < keyValues.length - 1; i += 2) {
            builder.addKeyValue(String.valueOf(keyValues[i]), keyValues[i + 1]);
        }
    }
}
