package ru.ildar.schoolpoint.assessment.domain;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface AttemptRepository extends JpaRepository<QuizAttemptEntity, UUID> {

    @EntityGraph(attributePaths = "answers")
    Optional<QuizAttemptEntity> findById(UUID id);

    boolean existsByStudentIdAndQuizVersionIdAndStatus(Long studentId, UUID quizVersionId, AttemptStatus status);
}
