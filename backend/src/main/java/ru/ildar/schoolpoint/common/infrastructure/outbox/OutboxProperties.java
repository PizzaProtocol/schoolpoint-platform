package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.constraints.NotNull;
import java.time.Duration;

/**
 * Configuration properties for outbox infrastructure.
 */
@ConfigurationProperties(prefix = "outbox")
@Validated
public record OutboxProperties(
    
    @NotNull
    Recovery recovery
) {
    
    /**
     * Configuration for reclaiming stale PROCESSING outbox events.
     *
     * A PROCESSING event is considered stale when:
     *
     * now - processing_started_at > staleThreshold
     *
     * Stale events may be reclaimed by recovery workers.
     *
     * This threshold protects against:
     * - permanently stuck workers
     * - crashed worker instances
     * - abandoned PROCESSING events
     *
     * Threshold must remain within operationally safe bounds:
     * - too small -> false-positive recovery
     * - too large -> stuck events never recover
     */
    public record Recovery(
        
        @NotNull
        Duration staleThreshold,
        
        int batchSize
    ) {
        private static final Duration MIN_STALE_THRESHOLD = Duration.ofSeconds(5);
        private static final Duration MAX_STALE_THRESHOLD = Duration.ofHours(24);
        private static final int MIN_BATCH_SIZE = 1;
        private static final int MAX_BATCH_SIZE = 1000;

        public Recovery {
            if (staleThreshold == null) {
                throw new IllegalArgumentException("staleThreshold must not be null");
            }
            if (staleThreshold.isNegative() || staleThreshold.isZero()) {
                throw new IllegalArgumentException("staleThreshold must be positive");
            }
            if (staleThreshold.compareTo(MIN_STALE_THRESHOLD) < 0) {
                throw new IllegalArgumentException(
                    "staleThreshold must be >= " + MIN_STALE_THRESHOLD
                );
            }
            if (staleThreshold.compareTo(MAX_STALE_THRESHOLD) > 0) {
                throw new IllegalArgumentException(
                    "staleThreshold must be <= " + MAX_STALE_THRESHOLD
                );
            }
            if (batchSize < MIN_BATCH_SIZE) {
                throw new IllegalArgumentException(
                    "batchSize must be >= " + MIN_BATCH_SIZE
                );
            }
            if (batchSize > MAX_BATCH_SIZE) {
                throw new IllegalArgumentException(
                    "batchSize must be <= " + MAX_BATCH_SIZE
                );
            }
        }
    }
}
