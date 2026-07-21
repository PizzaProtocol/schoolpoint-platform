package ru.ildar.schoolpoint.cmf.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;
import ru.ildar.schoolpoint.cmf.domain.enums.ModerationStatus;
import ru.ildar.schoolpoint.cmf.domain.model.ModerationTask;

import java.util.List;
import java.util.Optional;

@Repository
public interface ModerationTaskRepository extends JpaRepository<ModerationTask, Long> {

    Optional<ModerationTask> findByIdAndIsDeletedFalse(Long id);

    List<ModerationTask> findByDraftIdAndIsDeletedFalse(Long draftId);

    Page<ModerationTask> findByIsDeletedFalse(Pageable pageable);

    @Query("SELECT mt FROM ModerationTask mt WHERE mt.isDeleted = false AND " +
           "(:status IS NULL OR mt.status = :status) AND " +
           "(:reviewerId IS NULL OR mt.reviewerId = :reviewerId)")
    Page<ModerationTask> search(
        @Param("status") ModerationStatus status,
        @Param("reviewerId") Long reviewerId,
        Pageable pageable
    );

    List<ModerationTask> findByReviewerIdAndStatusAndIsDeletedFalse(Long reviewerId, ModerationStatus status);

    List<ModerationTask> findByStatusAndIsDeletedFalse(ModerationStatus status);

    List<ModerationTask> findByContentTypeAndIsDeletedFalse(ContentType contentType);
}
