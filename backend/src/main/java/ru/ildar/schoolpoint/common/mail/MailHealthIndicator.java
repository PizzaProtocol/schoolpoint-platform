package ru.ildar.schoolpoint.common.mail;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.HealthIndicator;
import org.springframework.stereotype.Component;

/**
 * Spring Boot {@link HealthIndicator} that contributes the {@code mail}
 * entry to {@code /actuator/health}.
 *
 * <p>Status:
 * <ul>
 *     <li>{@code UP} — the active provider reports {@link EmailProvider#health()}
 *         as true and the active provider name is known</li>
 *     <li>{@code DOWN} — the active provider reports {@code health() == false}
 *         (configuration missing or connection unreachable)</li>
 *     <li>{@code UNKNOWN} — there is no active provider (factory empty)</li>
 * </ul>
 *
 * <p>The check is non-destructive: it verifies that the active provider's
 * configuration is present and that the provider's lightweight health
 * probe passes. It does NOT send an email. The actual SMTP send path
 * is exercised on the first real delivery.
 */
@Slf4j
@Component("mail")
@RequiredArgsConstructor
public class MailHealthIndicator implements HealthIndicator {

    private final EmailProviderFactory providerFactory;

    @Override
    public Health health() {
        EmailProvider active;
        try {
            active = providerFactory.active();
        } catch (Exception e) {
            return Health.unknown()
                    .withDetail("reason", "no active provider")
                    .build();
        }
        if (active == null) {
            return Health.unknown()
                    .withDetail("reason", "active provider is null")
                    .build();
        }
        String name = active.providerName();
        boolean ok;
        try {
            ok = active.health();
        } catch (Exception e) {
            log.debug("Mail health check threw for provider {}: {}", name, e.getMessage());
            return Health.down()
                    .withDetail("provider", name)
                    .withDetail("reason", "health() threw: " + e.getClass().getSimpleName()
                            + ": " + e.getMessage())
                    .build();
        }
        Health.Builder builder = ok ? Health.up() : Health.down();
        return builder
                .withDetail("provider", name)
                .withDetail("available", ok)
                .build();
    }
}
