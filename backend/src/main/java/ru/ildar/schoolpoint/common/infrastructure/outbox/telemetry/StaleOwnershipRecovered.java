package ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry;

import java.time.Instant;
import java.util.UUID;
import java.util.Objects;

/**
 * Published when stale ownership is recovered during startup recovery.
 * Stale ownership occurs when processing_started_at exceeds the stuck threshold.
 */
public final class StaleOwnershipRecovered extends OutboxTelemetryEvent {
    
    private final UUID eventId;
    private final String workerId;
    private final Instant recoveredAt;
    
    public StaleOwnershipRecovered(UUID eventId, String workerId, Instant recoveredAt) {
        this.eventId = Objects.requireNonNull(eventId, "eventId must not be null");
        this.workerId = Objects.requireNonNull(workerId, "workerId must not be null");
        this.recoveredAt = Objects.requireNonNull(recoveredAt, "recoveredAt must not be null");
    }
    
    public UUID eventId() {
        return eventId;
    }
    
    public String workerId() {
        return workerId;
    }
    
    public Instant recoveredAt() {
        return recoveredAt;
    }
    
    @Override
    public void accept(OutboxTelemetryVisitor visitor) {
        visitor.visit(this);
    }
}
