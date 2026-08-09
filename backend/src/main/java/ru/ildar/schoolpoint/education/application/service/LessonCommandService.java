package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.application.dto.LessonCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.LessonUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.logging.LessonOperationLogger;

/**
 * Командный конвейер {@link Lesson}: валидация → мутация → персистентность → лог.
 * <p>
 * Единственный компонент, который видит все детали выполнения команд:
 * {@link LessonValidationService}, {@link LessonFactory},
 * {@link LessonPersistenceService} и {@link LessonReorderService}.
 * Оркестрационный слой ({@link LessonService}) зависит только от этого класса.
 */
@Service
@RequiredArgsConstructor
public class LessonCommandService {

    private final LessonValidationService lessonValidationService;
    private final LessonFactory lessonFactory;
    private final LessonPersistenceService lessonPersistenceService;
    private final LessonReorderService lessonReorderService;
    private final LessonOperationLogger lessonOperationLogger;

    public Lesson create(Topic topic, LessonCreateRequest request, Long userId) {
        lessonValidationService.validateCreate(topic, request);

        Lesson lesson = lessonFactory.create(topic, request, userId);

        Lesson saved = lessonPersistenceService.save(lesson);
        lessonOperationLogger.created(saved);
        return saved;
    }

    public Lesson update(Lesson lesson, LessonUpdateRequest request, Long userId) {
        lessonValidationService.validateUpdate(lesson, request);

        lesson.update(
            request.getTitle(),
            request.getDescription(),
            request.getEstimatedMinutes(),
            request.getSortOrder(),
            userId
        );

        Lesson saved = lessonPersistenceService.save(lesson);
        lessonOperationLogger.updated(saved);
        return saved;
    }

    public Lesson moveToTopic(Lesson lesson, Topic newTopic, Long userId) {
        lessonValidationService.validateMove(lesson, newTopic);

        lesson.moveToTopic(newTopic, userId);

        Lesson saved = lessonPersistenceService.save(lesson);
        lessonOperationLogger.moved(saved, newTopic);
        return saved;
    }

    public Lesson delete(Lesson lesson, Long userId) {
        lessonValidationService.validateDelete(lesson);

        lesson.markDeleted(userId);

        Lesson saved = lessonPersistenceService.save(lesson);
        lessonOperationLogger.deleted(saved);
        return saved;
    }

    public int reorder(Topic topic, ReorderRequest request, Long userId) {
        return lessonReorderService.reorder(topic, request, userId);
    }

    /**
     * Персистентность мутированного агрегата (lifecycle ops: archive/restore).
     */
    public Lesson persist(Lesson lesson) {
        Lesson saved = lessonPersistenceService.save(lesson);
        lessonOperationLogger.updated(saved);
        return saved;
    }
}