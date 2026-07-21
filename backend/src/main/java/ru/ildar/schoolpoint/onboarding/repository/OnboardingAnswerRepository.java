package ru.ildar.schoolpoint.onboarding.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.onboarding.entity.OnboardingAnswerEntity;

public interface OnboardingAnswerRepository extends JpaRepository<OnboardingAnswerEntity, Long> {

    boolean existsByStudentProfileIdAndQuestionId(Long studentProfileId, Long questionId);
}
