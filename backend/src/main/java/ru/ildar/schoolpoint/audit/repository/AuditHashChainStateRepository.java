package ru.ildar.schoolpoint.audit.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.audit.entity.AuditHashChainState;

import java.util.Optional;

/**
 * Repository for managing hash chain state with pessimistic locking.
 *
 * <p>Uses PESSIMISTIC_WRITE lock to ensure only one transaction
 * can read and advance the hash chain at a time.
 */
@Repository
public interface AuditHashChainStateRepository extends JpaRepository<AuditHashChainState, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM AuditHashChainState s WHERE s.id = :id")
    Optional<AuditHashChainState> findByIdWithLock(@Param("id") Long id);
}
