package ru.ildar.schoolpoint.config.logging;

import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * AOP aspect that logs scheduler job lifecycle: START, COMPLETE, FAILED.
 *
 * Apply via {@link LogScheduler} annotation on {@code @Scheduled} methods.
 */
@Aspect
@Component
public class SchedulerLoggingAspect {

    private static final Logger log = LoggerFactory.getLogger(SchedulerLoggingAspect.class);

    @Around("@annotation(logScheduler)")
    public Object logSchedulerExecution(ProceedingJoinPoint joinPoint, LogScheduler logScheduler) throws Throwable {
        String className = joinPoint.getSignature().getDeclaringType().getSimpleName();
        String methodName = joinPoint.getSignature().getName();
        String jobName = className + "." + methodName;

        log.atInfo()
            .addMarker(LogMarkers.SCHEDULER)
            .addKeyValue("event", LogEvent.SCHEDULER_START)
            .addKeyValue("scheduler", jobName)
            .log("Scheduler job started: {}", jobName);

        long startTime = System.currentTimeMillis();
        try {
            Object result = joinPoint.proceed();
            long duration = System.currentTimeMillis() - startTime;

            log.atInfo()
                .addMarker(LogMarkers.SCHEDULER)
                .addKeyValue("event", LogEvent.SCHEDULER_COMPLETE)
                .addKeyValue("scheduler", jobName)
                .addKeyValue("durationMs", duration)
                .log("Scheduler job completed: {} in {}ms", jobName, duration);

            return result;
        } catch (Throwable ex) {
            long duration = System.currentTimeMillis() - startTime;

            log.atError()
                .addMarker(LogMarkers.SCHEDULER)
                .addKeyValue("event", LogEvent.SCHEDULER_FAILED)
                .addKeyValue("scheduler", jobName)
                .addKeyValue("durationMs", duration)
                .setCause(ex)
                .log("Scheduler job failed: {} after {}ms", jobName, duration);

            throw ex;
        }
    }
}
