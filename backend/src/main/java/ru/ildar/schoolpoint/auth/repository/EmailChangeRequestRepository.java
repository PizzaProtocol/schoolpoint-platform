package ru.ildar.schoolpoint.auth.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.auth.entity.EmailChangeRequestEntity;
import ru.ildar.schoolpoint.auth.entity.EmailChangeStatus;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface EmailChangeRequestRepository extends JpaRepository<EmailChangeRequestEntity, UUID> {

    Optional<EmailChangeRequestEntity> findByTokenHash(String tokenHash);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM EmailChangeRequestEntity r WHERE r.tokenHash = :tokenHash")
    Optional<EmailChangeRequestEntity> findByTokenHashForUpdate(@Param("tokenHash") String tokenHash);

    @Query("SELECT r FROM EmailChangeRequestEntity r WHERE r.userId = :userId AND r.status = :status")
    Optional<EmailChangeRequestEntity> findActivePendingRequestByUserId(@Param("userId") Long userId, @Param("status") EmailChangeStatus status);

    boolean existsByNewEmailIgnoreCaseAndStatus(String newEmail, EmailChangeStatus status);

    @Query("SELECT r FROM EmailChangeRequestEntity r WHERE r.status IN :statuses AND r.createdAt < :cutoffDate")
    List<EmailChangeRequestEntity> findOldRequests(@Param("statuses") List<EmailChangeStatus> statuses, @Param("cutoffDate") Instant cutoffDate);

    @Modifying
    @Query("DELETE FROM EmailChangeRequestEntity r WHERE r.status IN :statuses AND r.createdAt < :cutoffDate")
    int deleteOldRequests(@Param("statuses") List<EmailChangeStatus> statuses, @Param("cutoffDate") Instant cutoffDate);

    @Modifying
    @Query("UPDATE EmailChangeRequestEntity r SET r.status = ru.ildar.schoolpoint.auth.entity.EmailChangeStatus.EXPIRED WHERE r.status = ru.ildar.schoolpoint.auth.entity.EmailChangeStatus.PENDING AND r.expiresAt < :now")
    int expirePendingRequests(@Param("now") Instant now);
}
