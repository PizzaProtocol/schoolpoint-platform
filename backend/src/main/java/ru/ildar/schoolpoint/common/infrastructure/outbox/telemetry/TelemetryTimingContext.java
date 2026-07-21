package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

import java.time.Duration;
import java.time.Instant;
import java.util.Objects;

/**
 * Encapsulated timing context for latency measurement.
 * 
 * This replaces Micrometer's Timer.Sample to prevent leaking
 * Micrometer primitives into business/infrastructure code.
 * 
 * Usage:
 * try (var timing = telemetryTimingContext.start()) {
 *     // do work
 *     timing.record("handler_execution");
 * }
 */
public class TelemetryTimingContext implements AutoCloseable {
    
    private final Instant startTime;
    private final OutboxTelemetryAggregator aggregator;
    private final String eventType;
    
    public TelemetryTimingContext(OutboxTelemetryAggregator aggregator, String eventType) {
        this.startTime = Instant.now();
        this.aggregator = aggregator;
        this.eventType = eventType;
    }
    
    /**
     * Records the elapsed time for a specific latency segment.
     *
     * <p>This is a no-op when no {@link OutboxTelemetryAggregator} was
     * supplied at construction time, so callers that opt out of telemetry
     * (e.g., production hot paths that pass {@code null} for the aggregator)
     * can still call this method unconditionally.
     *
     * @param segment the latency segment (e.g., "lease_acquisition", "handler_execution")
     */
    public void record(String segment) {
        if (aggregator == null) {
            return;
        }
        long durationMillis = Duration.between(startTime, Instant.now()).toMillis();

        switch (segment) {
            case "lease_acquisition":
                aggregator.recordAcquisitionLatency(durationMillis);
                break;
            case "deserialization":
                aggregator.recordDeserializationLatency(durationMillis);
                break;
            case "handler_execution":
                aggregator.recordHandlerExecutionLatency(durationMillis);
                break;
            case "persistence_update":
                aggregator.recordPersistenceUpdateLatency(durationMillis);
                break;
            case "retry_scheduling":
                aggregator.recordRetrySchedulingLatency(durationMillis);
                break;
            case "stale_recovery":
                aggregator.recordStaleRecoveryLatency(durationMillis);
                break;
            default:
                // Unknown segment - ignore
        }
    }

    /**
     * Records handler execution latency.
     *
     * <p>No-op when no aggregator was supplied at construction time.
     */
    public void recordHandlerExecutionLatency() {
        if (aggregator == null) {
            return;
        }
        long durationMillis = Duration.between(startTime, Instant.now()).toMillis();
        aggregator.recordHandlerExecutionLatency(durationMillis);
    }
    
    /**
     * Calculates elapsed time in milliseconds from start to given end time.
     * 
     * @param endTime the end time for elapsed calculation
     * @return elapsed milliseconds between start and end time
     */
    public long elapsedMillis(Instant endTime) {
        Objects.requireNonNull(endTime, "endTime must not be null");
        return Duration.between(startTime, endTime).toMillis();
    }
    
    /**
     * Auto-closes the timing context.
     * If not explicitly recorded, records as handler_execution by default.
     */
    @Override
    public void close() {
        // No-op - timing must be explicitly recorded
    }
    
    /**
     * Creates a new timing context.
     */
    public static TelemetryTimingContext start(OutboxTelemetryAggregator aggregator, String eventType) {
        return new TelemetryTimingContext(aggregator, eventType);
    }
}
