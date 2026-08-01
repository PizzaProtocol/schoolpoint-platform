package ru.ildar.schoolpoint.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Configuration for the centralized password subsystem.
 *
 * <p>Bound from the {@code app.password.*} properties.
 */
@ConfigurationProperties(prefix = "app.password")
public record PasswordProperties(

        History history,

        Expiration expiration
) {

    /**
     * Password history persistence settings.
     */
    public record History(
            @DefaultValue("false") boolean enabled,
            @DefaultValue("5") int maxEntries
    ) {
    }

    /**
     * Password lifetime policy settings.
     */
    public record Expiration(
            @DefaultValue("true") boolean enabled,
            @DefaultValue("90") int systemAdminDays,
            @DefaultValue("14") int warnBeforeDays
    ) {
    }
}
