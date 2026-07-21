package ru.ildar.schoolpoint.organization.infrastructure.event.outbox;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.organization.domain.event.DomainEvent;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Outbox publisher for reliable event publishing.
 * 
 * <p>CRITICAL: This implements the outbox pattern for reliable event publishing.
 * Events are written to the outbox table in the same transaction as the aggregate.
 * 
 * <p>Design principles:
 * - Events written in same transaction as aggregate
 * - Background job processes pending events
 * - Idempotent event publishing
 * - Retry mechanism for failed events
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class OutboxPublisher {

    private final OutboxRepository outboxRepository;
    private final ObjectMapper objectMapper;

    /**
     * Publish domain events to outbox.
     * 
     * <p>CRITICAL: This must be called in the same transaction as aggregate persistence.
     * Use REQUIRES_NEW to ensure outbox write is in same transaction as aggregate.
     * 
     * @param aggregateType the aggregate type (e.g., "Membership")
     * @param aggregateId the aggregate ID
     * @param events the domain events to publish
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void publishEvents(String aggregateType, Long aggregateId, List<DomainEvent> events) {
        if (events == null || events.isEmpty()) {
            return;
        }

        for (DomainEvent event : events) {
            try {
                String payload = objectMapper.writeValueAsString(event);
                OutboxMessage outboxMessage = OutboxMessage.create(
                    aggregateType,
                    aggregateId,
                    event.eventType(),
                    payload
                );
                outboxRepository.save(outboxMessage);
                log.debug("Published event to outbox: {} for aggregate: {}", event.eventType(), aggregateId);
            } catch (Exception e) {
                log.error("Failed to publish event to outbox: {} for aggregate: {}", 
                    event.eventType(), aggregateId, e);
                throw new RuntimeException("Failed to publish event to outbox", e);
            }
        }
    }

    /**
     * Process pending outbox messages.
     * 
     * <p>Called by background job to publish events to message broker.
     * 
     * <p>TODO: Implement actual message broker publishing (Kafka, RabbitMQ, etc.)
     */
    @Transactional
    public void processPendingMessages() {
        List<OutboxMessage> pendingMessages = outboxRepository.findPendingMessagesWithMaxRetries(3);
        
        for (OutboxMessage message : pendingMessages) {
            try {
                // TODO: Publish to message broker
                // messageBroker.publish(message.getEventType(), message.getPayload());
                
                message.markAsProcessed();
                outboxRepository.save(message);
                log.info("Processed outbox message: {}", message.getId());
            } catch (Exception e) {
                message.markAsFailed(e.getMessage());
                outboxRepository.save(message);
                log.error("Failed to process outbox message: {}", message.getId(), e);
            }
        }
    }

    /**
     * Cleanup old processed messages.
     * 
     * <p>Called by scheduled job to prevent outbox table growth.
     */
    @Transactional
    public void cleanupOldMessages() {
        LocalDateTime cutoff = LocalDateTime.now().minusDays(7);
        outboxRepository.deleteProcessedMessagesOlderThan(cutoff);
        log.info("Cleaned up outbox messages older than: {}", cutoff);
    }
}
