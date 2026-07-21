package ru.ildar.schoolpoint.config;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

/**
 * Time infrastructure configuration.
 *
 * <p><b>UTC-only policy:</b> This application uses UTC as the canonical timezone
 * for all backend operations. Local timezone semantics belong only at the presentation/UI layer.
 * This policy ensures consistent behavior across distributed environments and prevents
 * timezone drift bugs in time-sensitive operations.
 */
@Configuration
public class TimeConfiguration {

    /**
     * Provides the canonical UTC clock for application-wide time handling.
     *
     * <p>This is the single authoritative time source for all infrastructure operations.
     * All services use UTC to ensure consistent behavior across distributed environments
     * and prevent timezone drift bugs in time-sensitive operations.
     *
     * @return UTC clock instance
     */
    @Bean
    public Clock utcClock() {
        return Clock.systemUTC();
    }
}
