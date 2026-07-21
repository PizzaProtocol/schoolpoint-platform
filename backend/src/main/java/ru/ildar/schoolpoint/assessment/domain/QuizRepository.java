package ru.ildar.schoolpoint.assessment.domain;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface QuizRepository extends JpaRepository<QuizEntity, UUID> {

    @EntityGraph(attributePaths = {"versions", "versions.questions"})
    Optional<QuizEntity> findById(UUID id);

    // Loads complete Quiz aggregate:
    // Quiz -> Versions -> Questions
    @EntityGraph(attributePaths = {"versions", "versions.questions"})
    @Query("""
            SELECT DISTINCT q
            FROM QuizEntity q
            JOIN q.versions v
            WHERE v.quizType = :type
              AND v.status = 'PUBLISHED'
            """)
    Optional<QuizEntity> findByQuizTypeAndPublishedVersion(@Param("type") QuizType type);
}
