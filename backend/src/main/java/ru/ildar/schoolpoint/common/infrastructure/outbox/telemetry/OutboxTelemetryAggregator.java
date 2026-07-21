package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.DistributionSummary;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.LongAdder;

/**
 * Event-driven telemetry aggregator for outbox system.
 * 
 * This component consumes telemetry events and updates metrics without any repository access.
 * Metrics are maintained in-memory and evolve from emitted state transitions.
 * 
 * Architecture:
 * - Telemetry Producers: Emit OutboxTelemetryEvent instances
 * - Telemetry Aggregator: Consumes events and updates in-memory state
 * - Metric Exporters: Expose Micrometer metrics from in-memory state
 * 
 * This design ensures:
 * - Zero repository access in metrics layer
 * - Event-driven aggregation (no polling)
 * - Allocation-minimal hot paths
 * - Cardinality-safe telemetry
 */
@Component
public class OutboxTelemetryAggregator implements OutboxTelemetryVisitor, OutboxTelemetryPublisher {
    
    private static final Logger log = LoggerFactory.getLogger(OutboxTelemetryAggregator.class);
    
    private final MeterRegistry meterRegistry;
    
    // Counters (cardinality-safe tags only)
    private final Counter eventsCreated;
    private final Counter eventsProcessed;
    private final Counter eventsFailed;
    private final Counter eventsRetried;
    private final Counter staleEventRecoveries;
    private final Counter deadLetterTransitions;
    private final Counter duplicateDetections;
    
    // Failure category counters
    private final Counter failuresRetryable;
    private final Counter failuresNonRetryable;
    private final Counter failuresDeserialization;
    private final Counter failuresInfrastructure;
    private final Counter failuresTimeout;
    private final Counter failuresSchemaError;
    
    // Timers (latency segmentation)
    private final Timer acquisitionTimer;
    private final Timer deserializationTimer;
    private final Timer handlerExecutionTimer;
    private final Timer persistenceUpdateTimer;
    private final Timer retrySchedulingTimer;
    private final Timer staleRecoveryTimer;
    
    // Distribution Summaries
    private final DistributionSummary retryHistogram;
    private final DistributionSummary queueLag;
    private final DistributionSummary deadLetterAge;
    
    // In-memory state for gauges (no DB polling)
    private final LongAdder pendingCount = new LongAdder();
    private final LongAdder processingCount = new LongAdder();
    private final LongAdder failedCount = new LongAdder();
    private final LongAdder deadCount = new LongAdder();
    private final LongAdder stuckEventCount = new LongAdder();
    
    // Queue health tracking
    private final AtomicLong oldestPendingTimestamp = new AtomicLong(0);
    private final AtomicLong deadLetterGrowthRate = new AtomicLong(0);
    private final AtomicLong retryPressure = new AtomicLong(0);
    
    // Event type tracking (cardinality-safe - only for known event types)
    private final ConcurrentHashMap<String, LongAdder> eventTypeCounters = new ConcurrentHashMap<>();
    
    public OutboxTelemetryAggregator(MeterRegistry meterRegistry) {
        this.meterRegistry = meterRegistry;
        
        // Initialize counters (cardinality-safe tags)
        this.eventsCreated = Counter.builder("outbox.events.created")
            .description("Number of outbox events created")
            .register(meterRegistry);
        
        this.eventsProcessed = Counter.builder("outbox.events.processed")
            .description("Number of outbox events successfully processed")
            .register(meterRegistry);
        
        this.eventsFailed = Counter.builder("outbox.events.failed")
            .description("Number of outbox events that failed processing")
            .register(meterRegistry);
        
        this.eventsRetried = Counter.builder("outbox.events.retried")
            .description("Number of outbox event retry attempts")
            .register(meterRegistry);
        
        this.staleEventRecoveries = Counter.builder("outbox.events.recovered")
            .description("Number of stale event recoveries")
            .register(meterRegistry);
        
        this.deadLetterTransitions = Counter.builder("outbox.dead.letter.transitions")
            .description("Number of events transitioned to dead-letter")
            .register(meterRegistry);
        
        this.duplicateDetections = Counter.builder("outbox.duplicates.detected")
            .description("Number of duplicate event detections")
            .register(meterRegistry);
        
        // Failure category counters
        this.failuresRetryable = Counter.builder("outbox.failures")
            .description("Number of retryable failures")
            .tag("category", "retryable")
            .register(meterRegistry);
        
        this.failuresNonRetryable = Counter.builder("outbox.failures")
            .description("Number of non-retryable failures")
            .tag("category", "non_retryable")
            .register(meterRegistry);
        
        this.failuresDeserialization = Counter.builder("outbox.failures")
            .description("Number of deserialization failures")
            .tag("category", "deserialization")
            .register(meterRegistry);
        
        this.failuresInfrastructure = Counter.builder("outbox.failures")
            .description("Number of infrastructure failures")
            .tag("category", "infrastructure")
            .register(meterRegistry);
        
        this.failuresTimeout = Counter.builder("outbox.failures")
            .description("Number of timeout failures")
            .tag("category", "timeout")
            .register(meterRegistry);
        
        this.failuresSchemaError = Counter.builder("outbox.failures")
            .description("Number of schema error failures")
            .tag("category", "schema_error")
            .register(meterRegistry);
        
        // Initialize timers (latency segmentation)
        this.acquisitionTimer = Timer.builder("outbox.latency.acquisition")
            .description("Time taken to acquire events")
            .publishPercentiles(0.5, 0.95, 0.99)
            .sla(Duration.ofMillis(10), Duration.ofMillis(50), Duration.ofMillis(100))
            .register(meterRegistry);
        
        this.deserializationTimer = Timer.builder("outbox.latency.deserialization")
            .description("Time taken to deserialize event payload")
            .publishPercentiles(0.5, 0.95, 0.99)
            .sla(Duration.ofMillis(1), Duration.ofMillis(5), Duration.ofMillis(10))
            .register(meterRegistry);
        
        this.handlerExecutionTimer = Timer.builder("outbox.latency.handler_execution")
            .description("Time taken for handler execution")
            .publishPercentiles(0.5, 0.95, 0.99)
            .sla(Duration.ofMillis(100), Duration.ofMillis(500), Duration.ofSeconds(1))
            .register(meterRegistry);
        
        this.persistenceUpdateTimer = Timer.builder("outbox.latency.persistence_update")
            .description("Time taken to update persistence")
            .publishPercentiles(0.5, 0.95, 0.99)
            .sla(Duration.ofMillis(5), Duration.ofMillis(20), Duration.ofMillis(50))
            .register(meterRegistry);
        
        this.retrySchedulingTimer = Timer.builder("outbox.latency.retry_scheduling")
            .description("Time taken to schedule retry")
            .publishPercentiles(0.5, 0.95, 0.99)
            .sla(Duration.ofMillis(1), Duration.ofMillis(5), Duration.ofMillis(10))
            .register(meterRegistry);
        
        this.staleRecoveryTimer = Timer.builder("outbox.latency.stale_recovery")
            .description("Time taken to recover stale events")
            .publishPercentiles(0.5, 0.95, 0.99)
            .sla(Duration.ofMillis(50), Duration.ofMillis(200), Duration.ofMillis(500))
            .register(meterRegistry);
        
        // Initialize distribution summaries
        this.retryHistogram = DistributionSummary.builder("outbox.retry.histogram")
            .description("Histogram of retry counts")
            .publishPercentiles(0.5, 0.95, 0.99)
            .register(meterRegistry);
        
        this.queueLag = DistributionSummary.builder("outbox.queue.lag")
            .description("Queue lag in seconds")
            .publishPercentiles(0.5, 0.95, 0.99)
            .register(meterRegistry);
        
        this.deadLetterAge = DistributionSummary.builder("outbox.dead.letter.age")
            .description("Age of dead-letter events in seconds")
            .publishPercentiles(0.5, 0.95, 0.99)
            .register(meterRegistry);
        
        // Initialize gauges from in-memory state
        Gauge.builder("outbox.events.pending", pendingCount, LongAdder::sum)
            .description("Number of pending outbox events")
            .register(meterRegistry);
        
        Gauge.builder("outbox.events.processing", processingCount, LongAdder::sum)
            .description("Number of events currently being processed")
            .register(meterRegistry);
        
        Gauge.builder("outbox.events.failed.current", failedCount, LongAdder::sum)
            .description("Current number of failed outbox events awaiting action")
            .register(meterRegistry);
        
        Gauge.builder("outbox.events.dead", deadCount, LongAdder::sum)
            .description("Number of dead-letter outbox events")
            .register(meterRegistry);
        
        Gauge.builder("outbox.events.stuck", stuckEventCount, LongAdder::sum)
            .description("Number of stuck events")
            .register(meterRegistry);
        
        Gauge.builder("outbox.queue.oldest_age_seconds", this, agg -> agg.calculateOldestPendingAge())
            .description("Age of oldest pending event in seconds")
            .register(meterRegistry);
        
        Gauge.builder("outbox.dead.letter.growth_rate", deadLetterGrowthRate, AtomicLong::get)
            .description("Dead-letter growth rate per minute")
            .register(meterRegistry);
        
        Gauge.builder("outbox.retry.pressure", retryPressure, AtomicLong::get)
            .description("Retry pressure (events in retry state)")
            .register(meterRegistry);
    }
    
    /**
     * Processes a telemetry event.
     * This is the main entry point for telemetry aggregation.
     * 
     * NO logging in hot path - allocation-minimal.
     */
    public void process(OutboxTelemetryEvent event) {
        event.accept(this);
    }
    
    /**
     * Publishes a telemetry event.
     * Implementation of OutboxTelemetryPublisher interface.
     */
    @Override
    public void publish(OutboxTelemetryEvent event) {
        process(event);
    }
    
    // Visitor methods - allocation-minimal, no logging
    
    @Override
    public void visit(EventCreated event) {
        eventsCreated.increment();
        pendingCount.increment();
        incrementEventTypeCounter(event.eventType());
        updateOldestPendingTimestamp();
    }
    
    @Override
    public void visit(EventProcessingStarted event) {
        incrementEventTypeCounter(event.eventType());
    }
    
    @Override
    public void visit(EventProcessingCompleted event) {
        eventsProcessed.increment();
        processingCount.decrement();
        handlerExecutionTimer.record(Duration.ofMillis(event.processingDurationMillis()));
    }
    
    @Override
    public void visit(EventProcessingFailed event) {
        eventsFailed.increment();
        processingCount.decrement();
        failedCount.increment();
        retryHistogram.record(event.retryCount());
        incrementFailureCounter(event.failureCategory());
    }
    
    @Override
    public void visit(EventRetried event) {
        eventsRetried.increment();
        failedCount.decrement();
        pendingCount.increment();
        retryPressure.incrementAndGet();
    }
    
    @Override
    public void visit(StaleOwnershipRecovered event) {
        staleEventRecoveries.increment();
        processingCount.decrement();
        stuckEventCount.decrement();
        failedCount.increment();
        log.warn("Stale ownership recovered. eventId={}, workerId={}, recoveredAt={}", 
            event.eventId(), event.workerId(), event.recoveredAt());
    }
    
    @Override
    public void visit(DeadLetterTransition event) {
        deadLetterTransitions.increment();
        failedCount.decrement();
        deadCount.increment();
        deadLetterGrowthRate.incrementAndGet();
        retryHistogram.record(event.retryCount());
        incrementFailureCounter(event.failureCategory());
        log.warn("Dead-letter transition. eventType={}, retryCount={}, failureCategory={}", 
            event.eventType(), event.retryCount(), event.failureCategory());
    }
    
    @Override
    public void visit(DuplicateDetected event) {
        duplicateDetections.increment();
    }
    
    @Override
    public void visit(OwnershipAcquired event) {
        // Track ownership acquisition - could record to a timer or counter
        // Currently no specific metric for this, but we could add one if needed
    }
    
    @Override
    public void visit(OwnershipLost event) {
        // Track ownership loss - could record to a counter
        // Currently no specific metric for this, but we could add one if needed
    }
    
    @Override
    public void visit(OwnershipConflict event) {
        // Track ownership conflicts - could record to a counter
        // Currently no specific metric for this, but we could add one if needed
    }
    
    // Helper methods
    
    private void incrementEventTypeCounter(String eventType) {
        eventTypeCounters.computeIfAbsent(eventType, k -> new LongAdder()).increment();
    }
    
    private void incrementFailureCounter(String failureCategory) {
        switch (failureCategory) {
            case "retryable":
                failuresRetryable.increment();
                break;
            case "non_retryable":
                failuresNonRetryable.increment();
                break;
            case "deserialization":
                failuresDeserialization.increment();
                break;
            case "infrastructure":
                failuresInfrastructure.increment();
                break;
            case "timeout":
                failuresTimeout.increment();
                break;
            case "schema_error":
                failuresSchemaError.increment();
                break;
            default:
                failuresRetryable.increment();
        }
    }
    
    private void updateOldestPendingTimestamp() {
        long current = oldestPendingTimestamp.get();
        long now = System.currentTimeMillis();
        if (current == 0 || now < current) {
            oldestPendingTimestamp.set(now);
        }
    }
    
    private long calculateOldestPendingAge() {
        long oldest = oldestPendingTimestamp.get();
        if (oldest == 0) {
            return 0;
        }
        return (System.currentTimeMillis() - oldest) / 1000;
    }
    
    /**
     * Records handler execution latency.
     */
    public void recordHandlerExecutionLatency(long durationMillis) {
        handlerExecutionTimer.record(Duration.ofMillis(durationMillis));
    }
    
    /**
     * Records acquisition latency.
     * Encapsulated timing API - no Timer.Sample leakage.
     */
    public void recordAcquisitionLatency(long durationMillis) {
        acquisitionTimer.record(Duration.ofMillis(durationMillis));
    }
    
    /**
     * Records deserialization latency.
     */
    public void recordDeserializationLatency(long durationMillis) {
        deserializationTimer.record(Duration.ofMillis(durationMillis));
    }
    
    /**
     * Records persistence update latency.
     */
    public void recordPersistenceUpdateLatency(long durationMillis) {
        persistenceUpdateTimer.record(Duration.ofMillis(durationMillis));
    }
    
    /**
     * Records retry scheduling latency.
     */
    public void recordRetrySchedulingLatency(long durationMillis) {
        retrySchedulingTimer.record(Duration.ofMillis(durationMillis));
    }
    
    /**
     * Records stale recovery latency.
     */
    public void recordStaleRecoveryLatency(long durationMillis) {
        staleRecoveryTimer.record(Duration.ofMillis(durationMillis));
    }
    
    /**
     * Records queue lag.
     */
    public void recordQueueLag(long lagSeconds) {
        queueLag.record(lagSeconds);
    }
    
    /**
     * Records dead-letter age.
     */
    public void recordDeadLetterAge(long ageSeconds) {
        deadLetterAge.record(ageSeconds);
    }
    
    /**
     * Resets rate-based metrics (called periodically).
     */
    public void resetRateMetrics() {
        deadLetterGrowthRate.set(0);
        retryPressure.set(0);
    }
}
