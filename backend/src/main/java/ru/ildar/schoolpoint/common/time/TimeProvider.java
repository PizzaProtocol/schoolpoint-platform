package ru.ildar.schoolpoint.common.time;

import java.time.Instant;

/**
 * Time abstraction for domain layer.
 * 
 * <p>Provides deterministic time access for domain logic.
 * Enables testability by allowing time to be controlled in tests.
 * 
 * <p>Design principles:
 * - Infrastructure-independent (no Spring dependencies in interface)
 * - Uses Instant for distributed system safety (UTC, timezone-independent)
 * - Domain layer depends on abstraction, not system clock
 */
public interface TimeProvider {
    
    /**
     * Returns the current instant.
     * 
     * <p>Uses Instant for distributed system safety.
     * 
     * @return current instant in UTC
     */
    Instant now();
}
