package ru.ildar.schoolpoint.question.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.onboarding.projection.OnboardingStatsProjection;
import ru.ildar.schoolpoint.question.entity.StudentQuestionAttemptEntity;
import ru.ildar.schoolpoint.question.enums.AttemptSource;
import ru.ildar.schoolpoint.question.enums.QuestionFlowType;

import java.util.Optional;
import java.util.UUID;

public interface StudentQuestionAttemptRepository extends JpaRepository<StudentQuestionAttemptEntity, Long> {
    Optional<StudentQuestionAttemptEntity> findByIdempotencyKeyAndStudentProfileId(
            UUID idempotencyKey, Long studentProfileId);

    boolean existsByStudentProfileIdAndExerciseReferenceIdAndQuestionSnapshotIdAndAttemptSourceAndCorrectTrue(
            Long studentProfileId,
            Long exerciseReferenceId,
            UUID questionSnapshotId,
            AttemptSource attemptSource);

    boolean existsByStudentProfileIdAndQuestionIdAndCorrectTrue(Long studentProfileId, Long questionId);

    long countByStudentProfileId(Long studentProfileId);

    long countByStudentProfileIdAndCorrectTrue(Long studentProfileId);

    long countByStudentProfileIdAndCorrectFalse(Long studentProfileId);

    long countDistinctQuestionIdByStudentProfileIdAndCorrectTrue(Long studentProfileId);

    @Query(value = "SELECT COUNT(*) FROM student_question_attempts sqa " +
            "JOIN questions q ON sqa.question_id = q.id " +
            "WHERE sqa.student_profile_id = :studentProfileId AND q.flow_type = :flowType", nativeQuery = true)
    long countByStudentProfileIdAndQuestionFlowType(@Param("studentProfileId") Long studentProfileId, @Param("flowType") String flowType);

    @Query(value = "SELECT COUNT(DISTINCT sqa.question_id) FROM student_question_attempts sqa " +
            "JOIN questions q ON sqa.question_id = q.id " +
            "WHERE sqa.student_profile_id = :studentProfileId AND q.flow_type = :flowType AND sqa.correct = true", nativeQuery = true)
    long countDistinctCorrectByStudentProfileIdAndFlowType(@Param("studentProfileId") Long studentProfileId, @Param("flowType") QuestionFlowType flowType);

    @Query("SELECT CASE WHEN COUNT(sqa) > 0 THEN true ELSE false END as started, " +
            "COUNT(DISTINCT CASE WHEN sqa.correct = true THEN sqa.question.id END) as solvedCount, " +
            "COUNT(sqa) as totalAttempts, " +
            "sp.onboardingCompleted as completed " +
            "FROM StudentQuestionAttemptEntity sqa " +
            "JOIN sqa.question q " +
            "JOIN sqa.studentProfile sp " +
            "WHERE sp.id = :studentProfileId AND q.flowType = :flowType")
    OnboardingStatsProjection getOnboardingStats(@Param("studentProfileId") Long studentProfileId, @Param("flowType") QuestionFlowType flowType);
}
