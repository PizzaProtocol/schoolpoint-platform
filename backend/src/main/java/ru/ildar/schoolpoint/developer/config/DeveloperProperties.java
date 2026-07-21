package ru.ildar.schoolpoint.developer.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

/**
 * Конфигурация Developer Session.
 *
 * <p><b>Разграничение ответственности:</b>
 * <ul>
 *   <li>{@link ru.ildar.schoolpoint.developer.annotation.DevelopmentComponent @DevelopmentComponent} —
 *       регистрирует ли приложение все Developer API (контроллеры, SecurityFilterChain,
 *       AuthorizationManager). Внутри использует {@code @Profile({"dev", "local"})} +
 *       {@code @ConditionalOnProperty(name = "schoolpoint.development.enabled", havingValue = "true")}.</li>
 *   <li>{@code schoolpoint.development.enabled} — входит в состав
 *       {@code @DevelopmentComponent}, поэтому при {@code false} ни один
 *       Developer endpoint не регистрируется.</li>
 *   <li>{@code schoolpoint.development.session-timeout} — время жизни сессии
 *       после активации. По истечении сессия автоматически деактивируется
 *       при следующем обращении (ленивая инвалидация).</li>
 * </ul>
 */
@ConfigurationProperties("schoolpoint.development")
public record DeveloperProperties(
    boolean enabled,
    Duration sessionTimeout
) {
    public DeveloperProperties {
        if (sessionTimeout == null) {
            sessionTimeout = Duration.ofMinutes(15);
        }
    }
}
