package ru.ildar.schoolpoint.assessment.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface QuestionAttemptRepository extends JpaRepository<QuestionAttemptEntity, UUID> {

    List<QuestionAttemptEntity> findByStudentIdAndQuestionVersionId(Long studentId, UUID questionVersionId);

    /**
     * Find all attempts for any version of a given question.
     * Used by the teacher attempt viewing endpoint.
     */
    @Query("""
            SELECT a FROM QuestionAttemptEntity a
            JOIN QuestionVersionEntity v ON a.questionVersionId = v.id
            WHERE v.question.id = :questionId
            ORDER BY a.createdAt DESC
            """)
    List<QuestionAttemptEntity> findByQuestionId(@Param("questionId") UUID questionId);

    /**
     * Find all attempts for a specific question version.
     */
    List<QuestionAttemptEntity> findByQuestionVersionId(UUID questionVersionId);

    /**
     * Ids of the questions of one exercise the student has already attempted.
     *
     * <p>The attempt is matched by QUESTION, not by version: answering a question
     * counts as "this element of the work is done", and republishing the question
     * does not revoke the credit. An attempt of a question outside the exercise is
     * not counted.
     */
    @Query("""
            SELECT DISTINCT v.question.id
            FROM QuestionAttemptEntity a
            JOIN QuestionVersionEntity v ON a.questionVersionId = v.id
            WHERE a.studentId = :studentId
              AND v.question.exercise.id = :exerciseId
            """)
    List<UUID> findAttemptedQuestionIdsByStudentAndExercise(
            @Param("studentId") Long studentId,
            @Param("exerciseId") Long exerciseId);
}
