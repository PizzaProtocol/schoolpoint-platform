package ru.ildar.schoolpoint.approval.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.approval.entity.ApprovalRequestEntity;
import ru.ildar.schoolpoint.approval.enums.ApprovalStatus;

import java.util.Optional;

@Repository
public interface ApprovalRequestRepository extends JpaRepository<ApprovalRequestEntity, Long> {

    Optional<ApprovalRequestEntity> findByIdAndIsDeletedFalse(Long id);

    Page<ApprovalRequestEntity> findByIsDeletedFalse(Pageable pageable);

    Page<ApprovalRequestEntity> findByCreatedByAndIsDeletedFalse(Long createdBy, Pageable pageable);

    @Query("SELECT r FROM ApprovalRequestEntity r WHERE r.isDeleted = false AND " +
           "(:resourceType IS NULL OR r.resourceType = :resourceType) AND " +
           "(:status IS NULL OR r.status = :status) AND " +
           "(:createdBy IS NULL OR r.createdBy = :createdBy)")
    Page<ApprovalRequestEntity> search(
            @Param("resourceType") String resourceType,
            @Param("status") ApprovalStatus status,
            @Param("createdBy") Long createdBy,
            Pageable pageable
    );
}
