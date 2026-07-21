package ru.ildar.schoolpoint.infrastructure.time;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.time.TimeProvider;

import java.time.Instant;

/**
 * System time provider implementation.
 * 
 * <p>Infrastructure implementation of TimeProvider that uses system clock.
 * Used in production environment.
 * 
 * <p>Design principles:
 * - Infrastructure component (Spring-managed)
 * - Implements domain TimeProvider interface
 * - Uses system clock via Instant.now()
 */
@Component
public class SystemTimeProvider implements TimeProvider {

    @Override
    public Instant now() {
        return Instant.now();
    }
}
