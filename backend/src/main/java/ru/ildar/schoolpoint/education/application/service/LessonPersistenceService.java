package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

import java.util.List;

/**
 * Единственный персистентный фасад агрегата {@link Lesson}.
 * <p>
 * Инкапсулирует <b>все</b> операции JPA-сохранения {@link Lesson}.
 * Бизнес-сервисы не знают репозиторий и не вызывают {@code save/saveAll}
 * напрямую.
 */
@Service
@RequiredArgsConstructor
public class LessonPersistenceService {

    private final EducationLessonRepository lessonRepository;

    public Lesson save(Lesson lesson) {
        return lessonRepository.save(lesson);
    }

    public List<Lesson> saveAll(List<Lesson> lessons) {
        return lessonRepository.saveAll(lessons);
    }

    public List<Lesson> findActiveByTopicOrdered(Long topicId) {
        return lessonRepository.findByTopicIdAndIsDeletedFalseOrderBySortOrderAsc(topicId);
    }
}