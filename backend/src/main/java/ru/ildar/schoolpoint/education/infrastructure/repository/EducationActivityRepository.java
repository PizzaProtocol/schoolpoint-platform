package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.Activity;

import java.util.Optional;

@Repository
public interface EducationActivityRepository extends JpaRepository<Activity, Long> {

    @EntityGraph(attributePaths = {"lesson"})
    Optional<Activity> findByIdAndLessonIdAndIsDeletedFalse(Long id, Long lessonId);

    @EntityGraph(attributePaths = {"lesson"})
    Optional<Activity> findByIdAndIsDeletedFalse(Long id);

    @EntityGraph(attributePaths = {"lesson"})
    Page<Activity> findByLessonIdAndIsDeletedFalse(Long lessonId, Pageable pageable);

    boolean existsByLessonIdAndCodeAndIsDeletedFalse(Long lessonId, String code);

    boolean existsByLessonIdAndCodeAndIdNotAndIsDeletedFalse(Long lessonId, String code, Long excludeId);

    boolean existsByLessonIdAndIsDeletedFalse(Long lessonId);
}
