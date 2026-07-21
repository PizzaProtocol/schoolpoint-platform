package ru.ildar.schoolpoint.audit.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface AuditEventRepository extends JpaRepository<AuditEventEntity, Long>,
                                              JpaSpecificationExecutor<AuditEventEntity> {
    Optional<AuditEventEntity> findByEventId(UUID eventId);

    @Query("SELECT COUNT(e) FROM AuditEventEntity e WHERE e.occurredAt >= :from AND e.occurredAt <= :to")
    long countByOccurredAtBetween(@Param("from") Instant from, @Param("to") Instant to);

    @Query("SELECT COUNT(e) FROM AuditEventEntity e WHERE e.result = 'SUCCESS' AND e.occurredAt >= :from AND e.occurredAt <= :to")
    long countSuccessByOccurredAtBetween(@Param("from") Instant from, @Param("to") Instant to);

    @Query("SELECT COUNT(e) FROM AuditEventEntity e WHERE e.result = 'FAILURE' AND e.occurredAt >= :from AND e.occurredAt <= :to")
    long countFailureByOccurredAtBetween(@Param("from") Instant from, @Param("to") Instant to);

    @Query("SELECT COUNT(e) FROM AuditEventEntity e WHERE e.result = 'WARNING' AND e.occurredAt >= :from AND e.occurredAt <= :to")
    long countWarningByOccurredAtBetween(@Param("from") Instant from, @Param("to") Instant to);

    @Query("SELECT COUNT(e) FROM AuditEventEntity e WHERE e.category = 'AUTHENTICATION' AND e.occurredAt >= :from AND e.occurredAt <= :to")
    long countAuthenticationByOccurredAtBetween(@Param("from") Instant from, @Param("to") Instant to);

    @Query(value = "SELECT e.actor_id, e.actor_username, COUNT(*) as cnt FROM audit_events e " +
           "WHERE e.occurred_at >= :from AND e.occurred_at <= :to AND e.actor_id IS NOT NULL " +
           "GROUP BY e.actor_id, e.actor_username ORDER BY cnt DESC LIMIT :limit",
           nativeQuery = true)
    List<Object[]> findTopActors(@Param("from") Instant from, @Param("to") Instant to,
                                 @Param("limit") int limit);

    @Query(value = "SELECT e.details->>'reason' as reason, COUNT(*) as cnt FROM audit_events e " +
           "WHERE e.result = 'FAILURE' AND e.occurred_at >= :from AND e.occurred_at <= :to " +
           "AND e.details->>'reason' IS NOT NULL " +
           "GROUP BY reason ORDER BY cnt DESC LIMIT :limit",
           nativeQuery = true)
    List<Object[]> findTopErrors(@Param("from") Instant from, @Param("to") Instant to,
                                  @Param("limit") int limit);

    @Query(value = "SELECT EXTRACT(HOUR FROM e.occurred_at) as hour, COUNT(*) as cnt FROM audit_events e " +
           "WHERE e.occurred_at >= :from AND e.occurred_at <= :to " +
           "GROUP BY hour ORDER BY hour",
           nativeQuery = true)
    List<Object[]> findActivityByHour(@Param("from") Instant from, @Param("to") Instant to);

    @Query(value = "SELECT DATE(e.occurred_at) as day, COUNT(*) as cnt FROM audit_events e " +
           "WHERE e.occurred_at >= :from AND e.occurred_at <= :to " +
           "GROUP BY day ORDER BY day",
           nativeQuery = true)
    List<Object[]> findActivityByDay(@Param("from") Instant from, @Param("to") Instant to);

    @Query(value = "SELECT COUNT(*) FROM audit_events e " +
           "WHERE e.event_type IN ('LOGIN_FAILED') AND e.occurred_at >= :from AND e.occurred_at <= :to",
           nativeQuery = true)
    long countFailedLogins(@Param("from") Instant from, @Param("to") Instant to);

    @Query(value = "SELECT COUNT(*) FROM audit_events e " +
           "WHERE e.event_type IN ('ROLE_ASSIGNED', 'ROLE_REMOVED', 'ROLE_CREATED', 'ROLE_DELETED') " +
           "AND e.occurred_at >= :from AND e.occurred_at <= :to",
           nativeQuery = true)
    long countRoleChanges(@Param("from") Instant from, @Param("to") Instant to);
}
