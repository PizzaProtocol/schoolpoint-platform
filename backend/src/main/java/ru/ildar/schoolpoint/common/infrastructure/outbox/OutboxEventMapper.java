package ru.ildar.schoolpoint.common.infrastructure.outbox;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import ru.ildar.schoolpoint.common.domain.event.DomainEvent;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Stateless mapper responsible for:
 * - event serialization
 * - event type resolution
 * - outbox entity construction
 * 
 * All mapping logic is isolated here for testability and reusability.
 * 
 * Thread-safety: This mapper is stateless and contains no mutable state.
 * Thread safety additionally depends on injected collaborators.
 */
public final class OutboxEventMapper {

    private final ObjectMapper objectMapper;
    private final EventTypeRegistry eventTypeRegistry;

    public OutboxEventMapper(ObjectMapper objectMapper, EventTypeRegistry eventTypeRegistry) {
        this.objectMapper = Objects.requireNonNull(objectMapper, "objectMapper must not be null");
        this.eventTypeRegistry = Objects.requireNonNull(eventTypeRegistry, "eventTypeRegistry must not be null");
    }

    /**
     * Maps a single domain event to an outbox event entity.
     * 
     * @param aggregateType aggregate type, must not be null or blank
     * @param aggregateId aggregate ID, must not be null or blank
     * @param event domain event, must not be null
     * @param createdAt creation timestamp, must not be null
     * @return outbox event entity
     * @throws OutboxSerializationException if serialization fails
     * @throws IllegalArgumentException if aggregateType or aggregateId is blank
     */
    public OutboxEventEntity map(String aggregateType, String aggregateId, DomainEvent event, Instant createdAt) {
        Objects.requireNonNull(aggregateType, "aggregateType must not be null");
        Objects.requireNonNull(aggregateId, "aggregateId must not be null");
        Objects.requireNonNull(event, "event must not be null");
        Objects.requireNonNull(createdAt, "createdAt must not be null");

        if (aggregateType.isBlank()) {
            throw new IllegalArgumentException("aggregateType must not be blank");
        }
        if (aggregateId.isBlank()) {
            throw new IllegalArgumentException("aggregateId must not be blank");
        }

        String eventTypeKey = eventTypeRegistry.getTypeKey(event.getClass());

        try {
            String payload = objectMapper.writeValueAsString(event);
            
            return new OutboxEventEntity(
                UUID.randomUUID(),
                aggregateType,
                aggregateId,
                eventTypeKey,
                payload,
                createdAt
            );
        } catch (JsonProcessingException e) {
            throw new OutboxSerializationException(event.getClass(), eventTypeKey, e);
        }
    }

    /**
     * Maps multiple domain events to outbox event entities.
     * 
     * @param aggregateType aggregate type, must not be null or blank
     * @param aggregateId aggregate ID, must not be null or blank
     * @param events domain events, must not be null and must not contain null elements
     * @param createdAt creation timestamp, must not be null
     * @return list of outbox event entities
     * @throws OutboxSerializationException if any serialization fails
     * @throws IllegalArgumentException if aggregateType or aggregateId is blank
     * @throws NullPointerException if events list contains null elements
     */
    public List<OutboxEventEntity> mapAll(String aggregateType, String aggregateId, List<DomainEvent> events, Instant createdAt) {
        Objects.requireNonNull(events, "events must not be null");
        Objects.requireNonNull(createdAt, "createdAt must not be null");

        List<OutboxEventEntity> result = new ArrayList<>(events.size());
        for (DomainEvent event : events) {
            Objects.requireNonNull(event, "event must not be null");
            result.add(map(aggregateType, aggregateId, event, createdAt));
        }
        return result;
    }
}
