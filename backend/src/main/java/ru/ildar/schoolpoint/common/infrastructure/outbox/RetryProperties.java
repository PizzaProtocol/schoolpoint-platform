package ru.ildar.schoolpoint.common.infrastructure.outbox;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Immutable configuration properties for retry policy.
 */
@ConfigurationProperties(prefix = "outbox.retry")
@Validated
public record RetryProperties(
    @Min(value = 0, message = "maxRetries must be >= 0")
    int maxRetries,
    
    @Positive(message = "baseDelaySeconds must be > 0")
    long baseDelaySeconds,
    
    boolean enableJitter,
    
    @DecimalMin(value = "0.0", message = "jitterFactor must be >= 0")
    @DecimalMax(value = "1.0", message = "jitterFactor must be <= 1")
    double jitterFactor
) {
    public RetryProperties {
        if (maxRetries < 0) {
            throw new IllegalArgumentException("maxRetries must be >= 0");
        }
        if (baseDelaySeconds <= 0) {
            throw new IllegalArgumentException("baseDelaySeconds must be > 0");
        }
        if (jitterFactor < 0 || jitterFactor > 1) {
            throw new IllegalArgumentException("jitterFactor must be between 0 and 1");
        }
    }
}
