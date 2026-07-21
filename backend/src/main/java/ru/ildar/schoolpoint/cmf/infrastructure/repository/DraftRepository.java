package ru.ildar.schoolpoint.cmf.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;
import ru.ildar.schoolpoint.cmf.domain.enums.WorkflowStatus;
import ru.ildar.schoolpoint.cmf.domain.model.Draft;

import java.util.List;
import java.util.Optional;

@Repository
public interface DraftRepository extends JpaRepository<Draft, Long> {

    Optional<Draft> findByContentReference_ContentTypeAndContentReference_ContentIdAndIsDeletedFalse(
        ContentType contentType, Long contentId
    );

    Optional<Draft> findByIdAndIsDeletedFalse(Long id);

    Page<Draft> findByIsDeletedFalse(Pageable pageable);

    @Query("SELECT d FROM Draft d WHERE d.isDeleted = false AND " +
           "(:contentType IS NULL OR d.contentReference.contentType = :contentType) AND " +
           "(:workflowStatus IS NULL OR d.workflowState.status = :workflowStatus) AND " +
           "(:authorId IS NULL OR d.ownership.authorId = :authorId)")
    Page<Draft> search(
        @Param("contentType") ContentType contentType,
        @Param("workflowStatus") WorkflowStatus workflowStatus,
        @Param("authorId") Long authorId,
        Pageable pageable
    );

    List<Draft> findByOwnership_AuthorIdAndIsDeletedFalse(Long authorId);

    List<Draft> findByWorkflowState_StatusAndIsDeletedFalse(WorkflowStatus status);

    boolean existsByContentReference_ContentTypeAndContentReference_ContentIdAndIsDeletedFalse(
        ContentType contentType, Long contentId
    );
}
