package ru.ildar.schoolpoint.common.infrastructure.outbox;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Objects;

/**
 * Utility methods for PostgreSQL-compatible timestamp handling.
 * 
 * Enforces microsecond precision contract for PostgreSQL compatibility.
 */
public final class OutboxTime {

    private OutboxTime() {
        // Utility class
    }

    /**
     * Returns current time truncated to microseconds.
     * 
     * @param clock the clock to use, must not be null
     * @return current instant with microsecond precision
     */
    public static Instant now(Clock clock) {
        Objects.requireNonNull(clock, "clock must not be null");
        return truncateToMicros(clock.instant());
    }

    /**
     * Truncates Instant to microsecond precision for PostgreSQL compatibility.
     * 
     * @param instant the instant to truncate
     * @return instant truncated to microseconds, or null if input is null
     */
    public static Instant truncateToMicros(Instant instant) {
        if (instant == null) {
            return null;
        }
        return instant.truncatedTo(ChronoUnit.MICROS);
    }
}
