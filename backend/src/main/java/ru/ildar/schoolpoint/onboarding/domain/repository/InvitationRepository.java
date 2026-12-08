package ru.ildar.schoolpoint.onboarding.domain.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.onboarding.domain.model.Invitation;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationStatus;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface InvitationRepository extends JpaRepository<Invitation, Long> {

    Optional<Invitation> findByTokenHash(String tokenHash);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM Invitation i WHERE i.tokenHash = :tokenHash")
    Optional<Invitation> findByTokenHashForUpdate(@Param("tokenHash") String tokenHash);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM Invitation i WHERE i.id = :id")
    Optional<Invitation> findByIdForUpdate(@Param("id") Long id);

    @Query("SELECT i FROM Invitation i WHERE i.email = :email AND i.organizationId = :organizationId AND i.status = :status")
    Optional<Invitation> findByEmailAndOrganizationIdAndStatus(
        @Param("email") String email,
        @Param("organizationId") Long organizationId,
        @Param("status") InvitationStatus status
    );

    default Optional<Invitation> findPendingByEmailAndOrganizationId(String email, Long organizationId) {
        return findByEmailAndOrganizationIdAndStatus(email, organizationId, InvitationStatus.PENDING);
    }

    default Optional<Invitation> findActiveByEmailAndOrganizationId(String email, Long organizationId) {
        return findByEmailAndOrganizationIdAndStatus(email, organizationId, InvitationStatus.ACTIVE);
    }

    Page<Invitation> findByOrganizationId(Long organizationId, Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM Invitation i WHERE i.status IN (:statuses) AND i.expiresAt <= :now")
    List<Invitation> findExpiredForUpdate(@Param("statuses") List<InvitationStatus> statuses, @Param("now") LocalDateTime now);

    default List<Invitation> findActiveExpired(LocalDateTime now) {
        return findExpiredForUpdate(List.of(InvitationStatus.ACTIVE, InvitationStatus.PENDING, InvitationStatus.CREATED), now);
    }

    @Query("SELECT i FROM Invitation i WHERE i.status = :status AND i.expiresAt <= :now")
    List<Invitation> findByStatusAndExpiresAtBefore(
        @Param("status") InvitationStatus status,
        @Param("now") LocalDateTime now
    );

    void deleteByStatusAndCreatedAtBefore(InvitationStatus status, LocalDateTime createdAt);
}
