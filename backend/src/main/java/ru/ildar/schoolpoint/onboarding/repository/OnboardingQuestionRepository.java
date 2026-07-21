package ru.ildar.schoolpoint.onboarding.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import ru.ildar.schoolpoint.onboarding.entity.OnboardingAudience;
import ru.ildar.schoolpoint.onboarding.entity.OnboardingQuestionEntity;

import java.util.List;

public interface OnboardingQuestionRepository extends JpaRepository<OnboardingQuestionEntity, Long> {

    @EntityGraph(attributePaths = "options")
    @Query("""
            SELECT q
            FROM OnboardingQuestionEntity q
            WHERE q.audience = :audience
              AND q.active = true
              AND (:gradeLevel IS NULL OR q.gradeFrom IS NULL OR q.gradeFrom <= :gradeLevel)
              AND (:gradeLevel IS NULL OR q.gradeTo IS NULL OR q.gradeTo >= :gradeLevel)
            ORDER BY q.sortOrder
            """)
    List<OnboardingQuestionEntity> findActiveByAudienceAndGradeLevelOrderBySortOrder(
            OnboardingAudience audience,
            Integer gradeLevel
    );
}
