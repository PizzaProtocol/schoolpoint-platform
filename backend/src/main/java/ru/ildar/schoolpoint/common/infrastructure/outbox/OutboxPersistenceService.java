package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;

/**
 * Service for persisting outbox event entities.
 * 
 * This service performs DB work (saveAll) INSIDE transaction boundary.
 * 
 * Why transaction scope minimization matters:
 * - Transaction duration directly affects connection occupancy
 * - Connection pool is limited (typically 20-100 connections)
 * - Minimal transaction duration improves concurrent throughput
 * - This service has @Transactional annotation to ensure transactional persistence
 * 
 * Hibernate batching configuration requirements:
 * - spring.jpa.properties.hibernate.jdbc.batch_size=50 (or appropriate batch size)
 * - spring.jpa.properties.hibernate.order_inserts=true
 * - spring.jpa.properties.hibernate.order_updates=true
 * - spring.jpa.properties.hibernate.batch_versioned_data=true
 * - Without these, saveAll() may not actually batch
 * 
 * NOTE: UUID ID generation breaks JDBC batching because:
 * - Hibernate cannot batch non-sequential IDs
 * - PostgreSQL INSERT with UUID requires individual INSERT statements
 * - saveAll() degenerates to N INSERT statements despite configuration
 * - This is acceptable for moderate throughput
 * - Native SQL multi-row INSERT would be faster but is premature optimization
 * 
 * EntityManager.flush()/clear() considerations:
 * - NOT needed for this use case (insert-only, no updates)
 * - Would be premature optimization without measurements
 * - Only meaningful for very large batches (1000+ events) to prevent memory pressure
 * - For typical batch sizes (10-100 events), Hibernate handles this correctly
 */
@Service
public class OutboxPersistenceService {

    private final OutboxEventRepository outboxEventRepository;

    public OutboxPersistenceService(OutboxEventRepository outboxEventRepository) {
        this.outboxEventRepository = Objects.requireNonNull(outboxEventRepository, "outboxEventRepository must not be null");
    }

    /**
     * Persists outbox event entities in a single transaction.
     * 
     * This method performs DB work INSIDE transaction boundary.
     * Transaction scope is minimized to only persistence operations.
     * 
     * @param entities list of outbox event entities to persist
     */
    @Transactional
    public void persistEntities(List<OutboxEventEntity> entities) {
        Objects.requireNonNull(entities, "entities must not be null");
        
        // saveAll() triggers single flush with JDBC batching
        // Minimal transaction duration
        outboxEventRepository.saveAll(entities);
    }
}
