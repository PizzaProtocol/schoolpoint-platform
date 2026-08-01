package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.Lesson;

import java.util.Optional;

@Repository
public interface EducationLessonRepository extends JpaRepository<Lesson, Long> {

    @EntityGraph(attributePaths = {"topic", "activities"})
    Optional<Lesson> findByIdAndTopicIdAndIsDeletedFalse(Long id, Long topicId);

    @EntityGraph(attributePaths = {"topic", "activities"})
    Optional<Lesson> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph(attributePaths = {"topic"})
    Page<Lesson> findByIsDeletedFalse(Pageable pageable);

    @EntityGraph(attributePaths = {"topic"})
    @Query("SELECT l FROM Lesson l WHERE l.isDeleted = false AND " +
           "(:search IS NULL OR LOWER(l.title) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<Lesson> search(@Param("search") String search, Pageable pageable);

    @EntityGraph(attributePaths = {"topic"})
    Page<Lesson> findByTopicIdAndIsDeletedFalse(Long topicId, Pageable pageable);

    @EntityGraph(attributePaths = {"topic"})
    Page<Lesson> findByTopicIdAndIsDeletedFalseOrderBySortOrderAsc(Long topicId, Pageable pageable);

    boolean existsByTopicIdAndCodeAndIsDeletedFalse(Long topicId, String code);

    boolean existsByTopicIdAndCodeAndIdNotAndIsDeletedFalse(Long topicId, String code, Long excludeId);

    boolean existsByTopicIdAndIsDeletedFalse(Long topicId);
}
