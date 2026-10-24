package ru.ildar.schoolpoint.assessment.domain;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.education.application.dto.ExerciseStatsProjection;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AssessmentQuestionRepository extends JpaRepository<QuestionEntity, UUID>,
        JpaSpecificationExecutor<QuestionEntity> {

    @EntityGraph(attributePaths = {"versions", "versions.options", "versions.tags"})
    Optional<QuestionEntity> findById(UUID id);

    Page<QuestionEntity> findAll(Pageable pageable);

    Page<QuestionEntity> findAll(Specification<QuestionEntity> spec, Pageable pageable);

    List<QuestionEntity> findByExerciseIdAndIsDeletedFalse(Long exerciseId);

    /**
     * Ids of the questions of one exercise that are part of the student's work.
     *
     * <p>A question belongs to the work when it is not soft-deleted and has a
     * PUBLISHED version — exactly the state in which the student is able to open
     * and answer it (the student endpoints serve the published version only).
     * Draft-only, archived and deleted questions are not elements the student
     * could ever complete, so they must not block the completion of the work.
     */
    @Query("""
        SELECT DISTINCT v.question.id
        FROM QuestionVersionEntity v
        WHERE v.question.exercise.id = :exerciseId
          AND v.status = ru.ildar.schoolpoint.assessment.domain.QuestionStatus.PUBLISHED
          AND v.question.isDeleted = false
        """)
    List<UUID> findWorkQuestionIdsByExerciseId(@Param("exerciseId") Long exerciseId);

    @Query("SELECT q.exercise.id, COUNT(q) FROM AssessmentQuestionEntity q WHERE q.isDeleted = false AND q.exercise.id IN :ids GROUP BY q.exercise.id")
    List<Object[]> countByExerciseIdsGrouped(@Param("ids") List<Long> ids);

    @Query("""
        SELECT new ru.ildar.schoolpoint.education.application.dto.ExerciseStatsProjection(
            q.exercise.id,
            COUNT(q.id),
            COALESCE(SUM(qv.points), 0),
            ROUND(AVG(CAST(qv.difficultyLevel AS double)), 1)
        )
        FROM AssessmentQuestionEntity q
        JOIN q.versions qv
        WHERE q.isDeleted = false
          AND q.exercise.id IN :exerciseIds
          AND qv.versionNumber = q.currentVersion
        GROUP BY q.exercise.id
    """)
    List<ExerciseStatsProjection> findStatsByExerciseIds(@Param("exerciseIds") Collection<Long> exerciseIds);

    @Query("""
        SELECT new ru.ildar.schoolpoint.education.application.dto.ExerciseStatsProjection(
            q.exercise.id,
            COUNT(q.id),
            COALESCE(SUM(qv.points), 0),
            ROUND(AVG(CAST(qv.difficultyLevel AS double)), 1)
        )
        FROM AssessmentQuestionEntity q
        JOIN q.versions qv
        WHERE q.isDeleted = false
          AND q.exercise.id = :exerciseId
          AND qv.versionNumber = q.currentVersion
        GROUP BY q.exercise.id
    """)
    Optional<ExerciseStatsProjection> findStatsByExerciseId(@Param("exerciseId") Long exerciseId);

    @Query("""
        SELECT COUNT(q.id) FROM AssessmentQuestionEntity q
        JOIN q.versions qv
        WHERE q.isDeleted = false
          AND q.exercise.id = :exerciseId
          AND qv.versionNumber = q.currentVersion
          AND qv.questionType = :questionType
    """)
    long countActiveByExerciseIdAndQuestionType(
            @Param("exerciseId") Long exerciseId,
            @Param("questionType") QuestionType questionType);

    @Query("""
        SELECT COUNT(q.id) FROM AssessmentQuestionEntity q
        JOIN q.versions qv
        WHERE q.isDeleted = false
          AND q.exercise.id = :exerciseId
          AND qv.versionNumber = q.currentVersion
          AND qv.questionType = :questionType
          AND q.id <> :excludeQuestionId
    """)
    long countActiveByExerciseIdAndQuestionTypeExclude(
            @Param("exerciseId") Long exerciseId,
            @Param("questionType") QuestionType questionType,
            @Param("excludeQuestionId") UUID excludeQuestionId);
}
