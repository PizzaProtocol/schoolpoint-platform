package ru.ildar.schoolpoint.onboarding.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.onboarding.entity.OnboardingQuestionOptionEntity;

import java.util.Optional;

public interface OnboardingQuestionOptionRepository extends JpaRepository<OnboardingQuestionOptionEntity, Long> {

    Optional<OnboardingQuestionOptionEntity> findByQuestionIdAndValue(Long questionId, String value);
}
