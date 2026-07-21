package ru.ildar.schoolpoint.common.infrastructure.outbox;

import ru.ildar.schoolpoint.common.domain.event.DomainEvent;
import java.util.List;

/**
 * Service for transactionally appending domain events to the outbox.
 * 
 * Events are atomically persisted with the business transaction
 * and later asynchronously published by outbox workers.
 */
public interface OutboxService {
    
    /**
     * Appends domain events to the transactional outbox.
     * 
     * @param aggregateType aggregate type, must not be null or blank
     * @param aggregateId aggregate ID, must not be null or blank
     * @param events list of domain events, must not be null and must not contain null elements
     * 
     * If the event list is empty, the operation performs no persistence actions.
     * Events are persisted in the iteration order of the provided list
     * within a single append operation.
     * 
     * @throws NullPointerException if required arguments are null or if events contains null elements
     * @throws IllegalArgumentException if aggregateType or aggregateId is blank
     * @throws OutboxSerializationException if event serialization fails
     */
    void append(String aggregateType, String aggregateId, List<DomainEvent> events);
}
