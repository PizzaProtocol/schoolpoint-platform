package ru.ildar.schoolpoint.assessment.domain;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AssessmentQuestionRepository extends JpaRepository<QuestionEntity, UUID>,
        JpaSpecificationExecutor<QuestionEntity> {

    @EntityGraph(attributePaths = {"versions", "versions.options", "versions.tags"})
    Optional<QuestionEntity> findById(UUID id);

    Page<QuestionEntity> findAll(Pageable pageable);

    Page<QuestionEntity> findAll(Specification<QuestionEntity> spec, Pageable pageable);

    List<QuestionEntity> findByActivityIdAndIsDeletedFalse(Long activityId);
}
