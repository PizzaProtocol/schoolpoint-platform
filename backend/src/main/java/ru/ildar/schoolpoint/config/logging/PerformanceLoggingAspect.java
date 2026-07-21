package ru.ildar.schoolpoint.config.logging;

import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.stereotype.Component;

/**
 * AOP aspect that measures method execution time and logs slow methods.
 *
 * Apply via {@link LogPerformance} annotation on service methods.
 */
@Aspect
@Component
public class PerformanceLoggingAspect {

    private static final Logger log = LoggerFactory.getLogger(PerformanceLoggingAspect.class);

    @Around("@annotation(logPerformance)")
    public Object measurePerformance(ProceedingJoinPoint joinPoint, LogPerformance logPerformance) throws Throwable {
        String className = joinPoint.getSignature().getDeclaringType().getSimpleName();
        String methodName = joinPoint.getSignature().getName();
        String operation = className + "." + methodName;

        long startTime = System.currentTimeMillis();
        try {
            Object result = joinPoint.proceed();
            long duration = System.currentTimeMillis() - startTime;

            if (logPerformance.alwaysLog()) {
                log.atDebug()
                    .addMarker(LogMarkers.SLOW)
                    .addKeyValue("event", LogEvent.SLOW_SERVICE)
                    .addKeyValue("operation", operation)
                    .addKeyValue("durationMs", duration)
                    .addKeyValue("thresholdMs", logPerformance.thresholdMs())
                    .log("{}", operation);
            } else if (duration > logPerformance.thresholdMs()) {
                log.atWarn()
                    .addMarker(LogMarkers.SLOW)
                    .addKeyValue("event", LogEvent.SLOW_SERVICE)
                    .addKeyValue("operation", operation)
                    .addKeyValue("durationMs", duration)
                    .addKeyValue("thresholdMs", logPerformance.thresholdMs())
                    .log("{}", operation);
            }

            return result;
        } catch (Throwable ex) {
            long duration = System.currentTimeMillis() - startTime;
            log.atError()
                .addMarker(LogMarkers.SLOW)
                .addKeyValue("event", LogEvent.SERVICE_FAILED)
                .addKeyValue("operation", operation)
                .addKeyValue("durationMs", duration)
                .setCause(ex)
                .log("{}", operation);
            throw ex;
        }
    }
}
