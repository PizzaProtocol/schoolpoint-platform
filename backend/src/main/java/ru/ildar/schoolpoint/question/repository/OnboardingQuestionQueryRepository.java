package ru.ildar.schoolpoint.question.repository;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.question.entity.QuestionEntity;

import java.util.Optional;

public interface OnboardingQuestionQueryRepository extends JpaRepository<QuestionEntity, Long> {

    @Query(value = "SELECT COUNT(*) FROM questions q WHERE q.active = true AND q.flow_type = 'ONBOARDING' AND NOT EXISTS (SELECT 1 FROM student_question_attempts sqa WHERE sqa.question_id = q.id AND sqa.student_profile_id = :studentProfileId AND sqa.correct = true)", nativeQuery = true)
    long countUnsolvedOnboardingQuestions(@Param("studentProfileId") Long studentProfileId);

    @Query(value = "SELECT * FROM questions q WHERE q.active = true AND q.flow_type = 'ONBOARDING' AND NOT EXISTS (SELECT 1 FROM student_question_attempts sqa WHERE sqa.question_id = q.id AND sqa.student_profile_id = :studentProfileId AND sqa.correct = true) ORDER BY q.id OFFSET :randomOffset LIMIT 1", nativeQuery = true)
    Optional<QuestionEntity> findRandomUnsolvedOnboardingQuestion(@Param("studentProfileId") Long studentProfileId, @Param("randomOffset") int randomOffset);

    @Query(value = "SELECT EXISTS(SELECT 1 FROM questions q WHERE q.active = true AND q.flow_type = 'ONBOARDING' AND NOT EXISTS (SELECT 1 FROM student_question_attempts sqa WHERE sqa.question_id = q.id AND sqa.student_profile_id = :studentProfileId AND sqa.correct = true))", nativeQuery = true)
    boolean existsNextOnboardingQuestion(@Param("studentProfileId") Long studentProfileId);
}
