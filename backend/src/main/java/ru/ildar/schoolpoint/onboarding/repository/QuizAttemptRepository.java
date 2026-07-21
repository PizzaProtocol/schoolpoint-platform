package ru.ildar.schoolpoint.onboarding.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.onboarding.entity.QuizAttemptEntity;

public interface QuizAttemptRepository extends JpaRepository<QuizAttemptEntity, Long> {
}