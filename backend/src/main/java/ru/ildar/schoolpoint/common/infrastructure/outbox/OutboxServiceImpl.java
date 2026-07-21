package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.domain.event.DomainEvent;

import java.time.Clock;
import java.util.List;
import java.util.Objects;

/**
 * Service for transactionally appending domain events to the outbox.
 * 
 * This service orchestrates:
 * - preparation phase (serialization and mapping outside transaction)
 * - persistence phase (database operations inside transaction)
 * 
 * Transaction scope is intentionally minimized to persistence operations only
 * to reduce transaction lifetime and connection occupancy under load.
 */
@Service
public class OutboxServiceImpl implements OutboxService {

    private final OutboxEventMapper eventMapper;
    private final OutboxPersistenceService persistenceService;
    private final Clock clock;

    public OutboxServiceImpl(
            OutboxEventMapper eventMapper,
            OutboxPersistenceService persistenceService,
            Clock clock
    ) {
        this.eventMapper = Objects.requireNonNull(eventMapper, "eventMapper must not be null");
        this.persistenceService = Objects.requireNonNull(persistenceService, "persistenceService must not be null");
        this.clock = Objects.requireNonNull(clock, "clock must not be null");
    }

    @Override
    public void append(String aggregateType, String aggregateId, List<DomainEvent> events) {
        Objects.requireNonNull(aggregateType, "aggregateType must not be null");
        Objects.requireNonNull(aggregateId, "aggregateId must not be null");
        Objects.requireNonNull(events, "events must not be null");

        if (events.isEmpty()) {
            return;
        }

        // Preparation phase: serialization and mapping outside transaction
        List<OutboxEventEntity> entities = eventMapper.mapAll(
            aggregateType,
            aggregateId,
            events,
            OutboxTime.now(clock)
        );

        // Persistence phase: database operations inside transaction
        persistenceService.persistEntities(entities);
    }
}
