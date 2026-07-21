package ru.ildar.schoolpoint.common.infrastructure.outbox;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.infrastructure.outbox.telemetry.*;
import ru.ildar.schoolpoint.common.mail.MailFailureType;
import ru.ildar.schoolpoint.common.mail.MailSendException;
import ru.ildar.schoolpoint.common.mail.MailUtils;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.UUID;

/**
 * Service for executing outbox events.
 * Uses distributed lease ownership with PostgreSQL row locking.
 * 
 * <p>Distributed lease ownership model:
 * <ul>
 *   <li>Uses processing_token (UUID) for ownership fencing</li>
 *   <li>Validates ownership on state transitions (markAsProcessed, markAsFailed)</li>
 *   <li>Enforces retry exhaustion pattern: PROCESSING -> FAILED -> DEAD</li>
 *   <li>Lease expiration handled by recovery component</li>
 * </ul>
 */
@Service
public class OutboxProcessorService {

    private static final Logger log = LoggerFactory.getLogger(OutboxProcessorService.class);

    private final OutboxEventRepository outboxEventRepository;
    private final ApplicationEventPublisher eventPublisher;
    private final ObjectMapper objectMapper;
    private final EventTypeRegistry eventTypeRegistry;
    private final OutboxTelemetryPublisher telemetryPublisher;
    private final RetryPolicy retryPolicy;
    private final Clock clock;

    public OutboxProcessorService(OutboxEventRepository outboxEventRepository,
                                  ApplicationEventPublisher eventPublisher,
                                  ObjectMapper objectMapper,
                                  EventTypeRegistry eventTypeRegistry,
                                  OutboxTelemetryPublisher telemetryPublisher,
                                  RetryPolicy retryPolicy,
                                  Clock clock) {
        this.outboxEventRepository = outboxEventRepository;
        this.eventPublisher = eventPublisher;
        this.objectMapper = objectMapper;
        this.eventTypeRegistry = eventTypeRegistry;
        this.telemetryPublisher = telemetryPublisher;
        this.retryPolicy = retryPolicy;
        this.clock = clock;
    }

    /**
     * Executes a single outbox event inside an isolated transaction.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void executeSingleEvent(UUID eventId) {
        OutboxEventEntity event = outboxEventRepository.findById(eventId).orElse(null);
        if (event == null) {
            return;
        }

        // Use processing_token for ownership fencing
        UUID processingToken = event.getProcessingToken();

        String eventType = event.getEventType();
        telemetryPublisher.publish(new EventProcessingStarted(eventType));

        var handlerTiming = TelemetryTimingContext.start(null, eventType);
        try {
            var deserializationTiming = TelemetryTimingContext.start(null, eventType);
            Class<?> eventClass = eventTypeRegistry.getClass(eventType);
            Object domainEvent = objectMapper.readValue(event.getPayload(), eventClass);
            deserializationTiming.record("deserialization");
            
            // Publish event
            eventPublisher.publishEvent(domainEvent);
            
            // Mark as processed using processing_token
            outboxEventRepository.markAsProcessed(event.getId(), OutboxTime.now(clock), processingToken);
            
            handlerTiming.recordHandlerExecutionLatency();
            telemetryPublisher.publish(new EventProcessingCompleted(eventType, handlerTiming.elapsedMillis(OutboxTime.now(clock))));
            
        } catch (Exception e) {
            handlerTiming.recordHandlerExecutionLatency();

            // DEBUG: log full stacktrace to local diagnostics channel.
            // Marker is the diagnostic tag from EMAIL_DEBUG_* so the operator can grep it.
            log.error("[EMAIL_DEBUG] OutboxProcessorService caught exception during event execution: "
                            + "eventType={}, eventId={}, retryCount={}, exceptionType={}, message={}",
                    eventType, event.getId(), event.getRetryCount(),
                    e.getClass().getName(), e.getMessage(), e);

            // Classify failure and get retry decision
            FailureCategory category = classifyFailure(e);
            int nextRetryAttempt = event.getRetryCount() + 1;
            RetryDecision decision = retryPolicy.decideRetry(category, nextRetryAttempt);

            String errorMessage = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
            if (e instanceof MailSendException mse) {
                errorMessage = "[" + mse.getFailureType() + "] " + errorMessage
                        + (mse.getHttpStatus() != null ? " (http=" + mse.getHttpStatus() + ")" : "")
                        + " provider=" + mse.getProvider();
            }

            // Mark as failed or dead using processing_token
            if (decision.deadLetter()) {
                outboxEventRepository.markAsFailed(
                    event.getId(),
                    decision.nextRetryAt() != null ? Timestamp.from(decision.nextRetryAt()) : null,
                    errorMessage,
                    processingToken
                );
                // After FAILED transition, mark as DEAD
                outboxEventRepository.markAsDead(
                    event.getId(),
                    errorMessage
                );
                telemetryPublisher.publish(new DeadLetterTransition(eventType, event.getRetryCount(), category.name()));
                if (e instanceof MailSendException mse
                        && mse.getFailureType() == MailFailureType.PERMANENT) {
                    log.warn("EMAIL_SEND_MOVED_TO_DLQ: eventType={}, retryCount={}, "
                                    + "failureType=PERMANENT, provider={}, httpStatus={}, reason={}",
                            eventType, event.getRetryCount(),
                            mse.getProvider(), mse.getHttpStatus(), mse.getMessage());
                    log.error("[EMAIL_DEBUG] Outbox event moved to DEAD-LETTER queue. "
                                    + "eventType={}, provider={}, failureType=PERMANENT, detail={}",
                            eventType, mse.getProvider(), MailUtils.truncate(mse.getMessage()), e);
                }
            } else {
                outboxEventRepository.markAsFailed(
                    event.getId(),
                    decision.nextRetryAt() != null ? Timestamp.from(decision.nextRetryAt()) : null,
                    errorMessage,
                    processingToken
                );
                telemetryPublisher.publish(new EventRetried(eventType, event.getRetryCount()));
                if (e instanceof MailSendException mse) {
                    log.info("EMAIL_SEND_RETRY: eventType={}, retryCount={}, "
                                    + "failureType={}, provider={}, httpStatus={}, nextRetryAt={}, reason={}",
                            eventType, event.getRetryCount(),
                            mse.getFailureType(), mse.getProvider(),
                            mse.getHttpStatus(), decision.nextRetryAt(), mse.getMessage());
                    log.error("[EMAIL_DEBUG] Outbox event will be retried. eventType={}, "
                                    + "provider={}, failureType={}, nextRetryAt={}, detail={}",
                            eventType, mse.getProvider(), mse.getFailureType(),
                            decision.nextRetryAt(), MailUtils.truncate(mse.getMessage()), e);
                }
            }

            telemetryPublisher.publish(new EventProcessingFailed(eventType, category.name(), event.getRetryCount()));
        }
    }
    
    /**
     * Classifies failure into category for retry policy.
     */
    private FailureCategory classifyFailure(Throwable error) {
        if (error == null) {
            return FailureCategory.TRANSIENT;
        }

        // Mail-send failures carry an explicit failure type.
        // Walk the cause chain to find a MailSendException and honor its decision.
        Throwable cause = error;
        while (cause != null) {
            if (cause instanceof MailSendException mse) {
                if (mse.getFailureType() == MailFailureType.PERMANENT) {
                    return FailureCategory.INFRASTRUCTURE_FATAL;
                }
                return FailureCategory.TRANSIENT;
            }
            cause = cause.getCause();
        }

        cause = error;
        while (cause != null) {
            String className = cause.getClass().getName();
            
            // Poison events: data corruption, deserialization failures
            if (className.contains("JsonProcessingException") ||
                className.contains("JsonParseException") ||
                className.contains("UnrecognizedPropertyException") ||
                className.contains("InvalidFormatException")) {
                return FailureCategory.POISON_EVENT;
            }
            
            // Infrastructure fatal: missing handlers, configuration errors
            if (className.contains("NoSuchBeanDefinitionException") ||
                className.contains("HandlerNotFoundException") ||
                className.contains("BeanCreationException")) {
                return FailureCategory.INFRASTRUCTURE_FATAL;
            }
            
            // Transient: timeouts, network issues
            if (className.contains("TimeoutException") ||
                className.contains("SocketTimeoutException") ||
                className.contains("ConnectException")) {
                return FailureCategory.TRANSIENT;
            }
            
            cause = cause.getCause();
        }

        return FailureCategory.TRANSIENT;
    }
}
