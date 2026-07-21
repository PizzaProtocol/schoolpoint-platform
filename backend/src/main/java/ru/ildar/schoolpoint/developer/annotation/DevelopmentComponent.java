package ru.ildar.schoolpoint.developer.annotation;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Единая аннотация для всех Development-компонентов SchoolPoint.
 *
 * <p>Объединяет два механизма активации:
 * <ul>
 *   <li>{@link Profile @Profile({"dev", "local"})} — компонент создаётся
 *       только в development-средах (dev, local).</li>
 *   <li>{@link ConditionalOnProperty @ConditionalOnProperty} — компонент
 *       создаётся только при {@code schoolpoint.development.enabled=true}.</li>
 * </ul>
 *
 * <p>Использование:
 * <pre>{@code
 * @DevelopmentComponent
 * @RestController
 * @RequestMapping("/api/dev/...")
 * public class SomeDevController { ... }
 * }</pre>
 *
 * <p>Преимущества единой аннотации:
 * <ul>
 *   <li>Одна точка изменения политики активации</li>
 *   <li>Невозможно забыть второй механизм</li>
 *   <li>Все Development-компоненты гарантированно используют одинаковую стратегию</li>
 * </ul>
 */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Documented
@Profile({"dev", "local"})
@ConditionalOnProperty(
    name = "schoolpoint.development.enabled",
    havingValue = "true"
)
public @interface DevelopmentComponent {
}
