package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.LessonReadinessRequirement;

import java.util.List;
import java.util.Optional;

@Repository
public interface EducationLessonReadinessRepository extends JpaRepository<LessonReadinessRequirement, Long> {

    Optional<LessonReadinessRequirement> findByLessonIdAndIsDeletedFalse(Long lessonId);

    /**
     * Batch-загрузка требований для списков уроков: один запрос на весь набор.
     * Уроки без строки трактуются вызывающим сервисом как {@code minExercises = 0}
     * (та же lazy-default семантика, что в {@code LessonReadinessService}).
     */
    List<LessonReadinessRequirement> findByLessonIdInAndIsDeletedFalse(List<Long> lessonIds);
}
