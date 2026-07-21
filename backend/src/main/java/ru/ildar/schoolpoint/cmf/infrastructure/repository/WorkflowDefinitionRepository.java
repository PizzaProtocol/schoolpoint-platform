package ru.ildar.schoolpoint.cmf.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;
import ru.ildar.schoolpoint.cmf.domain.model.WorkflowDefinition;

import java.util.List;
import java.util.Optional;

@Repository
public interface WorkflowDefinitionRepository extends JpaRepository<WorkflowDefinition, Long> {

    Optional<WorkflowDefinition> findByNameAndContentTypeAndIsDeletedFalse(String name, ContentType contentType);

    Optional<WorkflowDefinition> findByIdAndIsDeletedFalse(Long id);

    Page<WorkflowDefinition> findByIsDeletedFalse(Pageable pageable);

    List<WorkflowDefinition> findByContentTypeAndIsActiveTrueAndIsDeletedFalse(ContentType contentType);

    List<WorkflowDefinition> findByIsActiveTrueAndIsDeletedFalse();

    boolean existsByNameAndContentTypeAndIsDeletedFalse(String name, ContentType contentType);
}
