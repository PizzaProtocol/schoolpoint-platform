package ru.ildar.schoolpoint.assessment.domain;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface QuizRepository extends JpaRepository<QuizEntity, UUID> {

    @EntityGraph(attributePaths = {"versions", "versions.questions"})
    Optional<QuizEntity> findById(UUID id);

    @EntityGraph(attributePaths = {"versions", "versions.questions"})
    @Query("""
            SELECT DISTINCT q
            FROM QuizEntity q
            JOIN q.versions v
            WHERE v.quizType = :type
              AND v.status = 'PUBLISHED'
            """)
    Optional<QuizEntity> findByQuizTypeAndPublishedVersion(@Param("type") QuizType type);

    @Query("""
            SELECT DISTINCT q FROM QuizEntity q
            JOIN q.versions v
            WHERE q.isDeleted = false
              AND v.versionNumber = q.currentVersion
              AND (:status IS NULL OR v.status = :status)
              AND (:search IS NULL OR LOWER(v.title) LIKE LOWER(CONCAT('%', :search, '%')))
            """)
    Page<QuizEntity> findQuizzesForListing(
            @Param("status") QuizStatus status,
            @Param("search") String search,
            Pageable pageable);
}
