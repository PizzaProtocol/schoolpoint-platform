package ru.ildar.schoolpoint.auth.ratelimit;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

/**
 * Mutable clock for testing purposes.
 * Allows shifting time forward to test rate limiting scenarios.
 */
public class MutableClock extends Clock {

    private Instant instant;
    private final ZoneId zone;

    public MutableClock(Instant initialInstant) {
        this.instant = initialInstant;
        this.zone = ZoneId.of("UTC");
    }

    public MutableClock() {
        this(Instant.parse("2024-01-01T00:00:00Z"));
    }

    @Override
    public ZoneId getZone() {
        return zone;
    }

    @Override
    public Clock withZone(ZoneId zone) {
        throw new UnsupportedOperationException("withZone not supported");
    }

    @Override
    public Instant instant() {
        return instant;
    }

    /**
     * Move the clock forward by the specified amount.
     */
    public void forward(long amount, ChronoUnit unit) {
        this.instant = instant.plus(amount, unit);
    }

    /**
     * Move the clock forward by the specified seconds.
     */
    public void forwardSeconds(long seconds) {
        forward(seconds, ChronoUnit.SECONDS);
    }

    /**
     * Move the clock forward by the specified minutes.
     */
    public void forwardMinutes(long minutes) {
        forward(minutes, ChronoUnit.MINUTES);
    }

    /**
     * Move the clock forward by the specified hours.
     */
    public void forwardHours(long hours) {
        forward(hours, ChronoUnit.HOURS);
    }

    /**
     * Set the clock to a specific instant.
     */
    public void setInstant(Instant instant) {
        this.instant = instant;
    }
}
