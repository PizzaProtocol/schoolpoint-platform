package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

/**
 * Visitor interface for processing telemetry events.
 * 
 * This enables type-safe event handling without instanceof checks
 * and allows the telemetry aggregator to handle each event type appropriately.
 */
public interface OutboxTelemetryVisitor {
    
    void visit(EventCreated event);
    void visit(OwnershipAcquired event);
    void visit(OwnershipLost event);
    void visit(EventProcessingStarted event);
    void visit(EventProcessingCompleted event);
    void visit(EventProcessingFailed event);
    void visit(EventRetried event);
    void visit(StaleOwnershipRecovered event);
    void visit(DeadLetterTransition event);
    void visit(OwnershipConflict event);
    void visit(DuplicateDetected event);
}
