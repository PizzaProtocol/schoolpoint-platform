package ru.ildar.schoolpoint.config.logging;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks a method for automatic performance logging.
 * If execution time exceeds {@link #thresholdMs()}, a WARN log is emitted.
 *
 * Usage:
 * <pre>
 * {@literal @}LogPerformance(thresholdMs = 300)
 * public LoginResponse login(LoginCommand command) { ... }
 * </pre>
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface LogPerformance {

    /**
     * Threshold in milliseconds. Methods exceeding this emit a WARN log.
     * Default: 300ms.
     */
    long thresholdMs() default 300;

    /**
     * If true, also log at DEBUG level for every invocation (with duration).
     * Default: false (only logs when threshold exceeded).
     */
    boolean alwaysLog() default false;
}
