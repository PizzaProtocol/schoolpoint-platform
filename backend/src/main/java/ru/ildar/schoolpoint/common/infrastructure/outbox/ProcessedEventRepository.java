package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;

public interface ProcessedEventRepository extends JpaRepository<ProcessedEventEntity, String> {

    @Transactional
    default boolean markAsProcessed(String eventKey) {
        try {
            save(new ProcessedEventEntity(eventKey));
            return true;
        } catch (DataIntegrityViolationException e) {
            return false;
        }
    }

    /**
     * Deletes processed event entries older than the threshold.
     * Used for cleanup jobs.
     *
     * @param threshold timestamp threshold
     * @param batchSize maximum number of rows to delete
     * @return number of deleted rows
     */
    @Modifying
    @Query(value = "DELETE FROM processed_events WHERE processed_at < :threshold LIMIT :batchSize", nativeQuery = true)
    int deleteOlderThan(@Param("threshold") Timestamp threshold, @Param("batchSize") int batchSize);
}
