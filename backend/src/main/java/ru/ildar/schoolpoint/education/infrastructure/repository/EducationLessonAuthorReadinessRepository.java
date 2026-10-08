package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.LessonAuthorReadiness;

import java.util.List;
import java.util.Optional;

@Repository
public interface EducationLessonAuthorReadinessRepository extends JpaRepository<LessonAuthorReadiness, Long> {

    Optional<LessonAuthorReadiness> findByLessonIdAndIsDeletedFalse(Long lessonId);

    /**
     * Batch-загрузка подтверждений автора для списков уроков: один запрос на весь набор.
     * Уроки без строки (или с {@code confirmed != true}) трактуются вызывающим
     * сервисом как {@code authorReady = false} — та же семантика,
     * что в {@code LessonReadinessService}.
     */
    List<LessonAuthorReadiness> findByLessonIdInAndIsDeletedFalse(List<Long> lessonIds);
}
