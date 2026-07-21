package ru.ildar.schoolpoint.config.logging;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks a repository/data-access method for slow query logging.
 * If execution time exceeds {@link #thresholdMs()}, a WARN log is emitted.
 *
 * Usage:
 * <pre>
 * {@literal @}LogSlowQuery(thresholdMs = 500)
 * public List&lt;UserEntity&gt; findActiveUsers() { ... }
 * </pre>
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface LogSlowQuery {

    /**
     * Threshold in milliseconds. Queries exceeding this emit a WARN log.
     * Default: 500ms.
     */
    long thresholdMs() default 500;
}
