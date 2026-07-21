package ru.ildar.schoolpoint.config.logging;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks a {@code @Scheduled} method for automatic scheduler logging.
 * Logs START, COMPLETE (with duration), or FAILED (with exception).
 *
 * Usage:
 * <pre>
 * {@literal @}LogScheduler
 * {@literal @}Scheduled(cron = "0 0 3 * * ?")
 * public void cleanupExpiredTokens() { ... }
 * </pre>
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface LogScheduler {
}
