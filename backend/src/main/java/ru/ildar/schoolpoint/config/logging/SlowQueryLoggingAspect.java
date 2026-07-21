package ru.ildar.schoolpoint.config.logging;

import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * AOP aspect that measures data-access method execution time and logs slow queries.
 *
 * Apply via {@link LogSlowQuery} annotation on repository methods.
 */
@Aspect
@Component
public class SlowQueryLoggingAspect {

    private static final Logger log = LoggerFactory.getLogger(SlowQueryLoggingAspect.class);

    @Around("@annotation(logSlowQuery)")
    public Object measureQueryPerformance(ProceedingJoinPoint joinPoint, LogSlowQuery logSlowQuery) throws Throwable {
        String className = joinPoint.getSignature().getDeclaringType().getSimpleName();
        String methodName = joinPoint.getSignature().getName();
        String repository = className;

        long startTime = System.currentTimeMillis();
        try {
            Object result = joinPoint.proceed();
            long duration = System.currentTimeMillis() - startTime;

            if (duration > logSlowQuery.thresholdMs()) {
                log.atWarn()
                    .addMarker(LogMarkers.DATABASE)
                    .addMarker(LogMarkers.SLOW)
                    .addKeyValue("event", LogEvent.SLOW_QUERY)
                    .addKeyValue("repository", repository)
                    .addKeyValue("method", methodName)
                    .addKeyValue("durationMs", duration)
                    .addKeyValue("thresholdMs", logSlowQuery.thresholdMs())
                    .log("{}.{}", repository, methodName);
            }

            return result;
        } catch (Throwable ex) {
            long duration = System.currentTimeMillis() - startTime;
            log.atError()
                .addMarker(LogMarkers.DATABASE)
                .addMarker(LogMarkers.SLOW)
                .addKeyValue("event", LogEvent.QUERY_FAILED)
                .addKeyValue("repository", repository)
                .addKeyValue("method", methodName)
                .addKeyValue("durationMs", duration)
                .setCause(ex)
                .log("{}.{}", repository, methodName);
            throw ex;
        }
    }
}
