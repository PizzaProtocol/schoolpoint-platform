package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.domain.event.DomainEvent;
import ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry.DuplicateDetected;
import ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry.OutboxTelemetryPublisher;

/**
 * Aspect for idempotent event handler execution.
 * Dynamically inspects method arguments to locate DomainEvent parameter,
 * supporting flexible handler signatures.
 */
@Aspect
@Component
public class IdempotentEventHandlerAspect {

    private static final Logger log = LoggerFactory.getLogger(IdempotentEventHandlerAspect.class);
    private final ProcessedEventRepository processedEventRepository;
    private final OutboxTelemetryPublisher telemetryPublisher;

    public IdempotentEventHandlerAspect(ProcessedEventRepository processedEventRepository,
                                       OutboxTelemetryPublisher telemetryPublisher) {
        this.processedEventRepository = processedEventRepository;
        this.telemetryPublisher = telemetryPublisher;
    }

    @Around("@annotation(ru.ildar.schoolpoint.common.infrastructure.outbox.IdempotentEventHandler)")
    public Object handleIdempotentEvent(ProceedingJoinPoint joinPoint) throws Throwable {
        // Dynamically locate DomainEvent argument
        DomainEvent event = extractDomainEvent(joinPoint.getArgs());
        if (event == null) {
            throw new IllegalArgumentException(
                "@IdempotentEventHandler method must have at least one DomainEvent parameter. " +
                "Method: " + joinPoint.getSignature().toShortString()
            );
        }

        String eventKey = event.getClass().getSimpleName() + ":" + event.eventId();
        
        if (!processedEventRepository.markAsProcessed(eventKey)) {
            telemetryPublisher.publish(new DuplicateDetected(event.getClass().getSimpleName()));
            log.warn("Duplicate domain event detected and ignored. Key: {}", eventKey);
            return null; 
        }
        
        return joinPoint.proceed();
    }

    /**
     * Extracts the first DomainEvent from method arguments.
     * Supports flexible handler signatures.
     */
    private DomainEvent extractDomainEvent(Object[] args) {
        for (Object arg : args) {
            if (arg instanceof DomainEvent) {
                return (DomainEvent) arg;
            }
        }
        return null;
    }
}
