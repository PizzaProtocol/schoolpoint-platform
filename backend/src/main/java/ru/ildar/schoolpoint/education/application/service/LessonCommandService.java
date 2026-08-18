package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.code.LessonCodeGenerator;
import ru.ildar.schoolpoint.education.application.dto.LessonPatchRequest;
import ru.ildar.schoolpoint.education.application.dto.LessonUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.logging.LessonOperationLogger;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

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
    private final EducationTopicRepository topicRepository;
    private final EducationLessonRepository lessonRepository;
    private final LessonCodeGenerator lessonCodeGenerator;

    /**
     * Draft-first создание (одна атомарная транзакция на уровне {@link LessonService}):
     * <ol>
     *   <li>PESSIMISTIC_WRITE на строку Topic — сериализация аллокации sortOrder;</li>
     *   <li>{@code code} из {@code lesson_code_seq} (глобально уникален);</li>
     *   <li>{@code sortOrder = MAX(sort_order) + 1} в рамках Topic;</li>
     *   <li>создание минимального DRAFT ({@code title/description/duration = null}).</li>
     * </ol>
     * Конкурентные {@code POST .../lessons} сериализуются на row-lock Topic;
     * коллизия кода невозможна при sequence (страховка — частичный unique index
     * {@code uq_lesson_topic_code_active} → 409 через DataIntegrityViolationException).
     */
    public Lesson createDraft(Topic topic, Long userId) {
        lessonValidationService.validateCreate(topic);

        Topic lockedTopic = topicRepository.findByIdForUpdate(topic.getId())
                .orElseThrow(() -> new NotFoundException("Topic not found: " + topic.getId()));

        String code = lessonCodeGenerator.generate();
        int sortOrder = lessonRepository.maxSortOrderByTopicId(lockedTopic.getId()) + 1;

        Lesson lesson = lessonFactory.create(lockedTopic, code, sortOrder, userId);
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
            userId
        );

        Lesson saved = lessonPersistenceService.save(lesson);
        lessonOperationLogger.updated(saved);
        return saved;
    }

    /**
     * Частичное сохранение Draft (PATCH): присутствующие поля применяются,
     * отсутствующие сохраняют текущее значение.
     */
    public Lesson patch(Lesson lesson, LessonPatchRequest request, Long userId) {
        lessonValidationService.validatePatch(lesson, request);

        lesson.updatePartial(
            request.isTitlePresent() ? request.getTitle() : lesson.getTitle(),
            request.isDescriptionPresent() ? request.getDescription() : lesson.getDescription(),
            request.isEstimatedMinutesPresent() ? request.getEstimatedMinutes() : lesson.getEstimatedMinutes(),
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