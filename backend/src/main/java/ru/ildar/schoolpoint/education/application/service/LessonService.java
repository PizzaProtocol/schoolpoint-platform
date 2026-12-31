package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.dto.LessonDraftResponse;
import ru.ildar.schoolpoint.education.application.dto.LessonPatchRequest;
import ru.ildar.schoolpoint.education.application.dto.LessonReadinessResponse;
import ru.ildar.schoolpoint.education.application.dto.LessonResponse;
import ru.ildar.schoolpoint.education.application.dto.LessonUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.dto.UpdateLessonReadinessRequest;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;

/**
 * Оркестрационный Application Service над {@link Lesson}.
 * <p>
 * Координирует только выполнение use case'ов и не содержит ни бизнес-
 * алгоритмов, ни технических деталей:
 * <ul>
 *   <li>{@link EditableStructureService} — разрешение рабочей структуры (ADR-014)</li>
 *   <li>{@link LessonCommandService} — все команды (валидация, мутация, персистентность, лог)</li>
 *   <li>{@link LessonQueryService} — построение {@link LessonResponse}</li>
 *   <li>{@link LessonAuditService} — аудит</li>
 * </ul>
 * <p>
 * Сервис не знает о JPA, не содержит {@code log.info(...)}, не вызывает
 * инфраструктурные helper-классы.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class LessonService {

    private final EditableStructureService editableStructureService;
    private final LessonCommandService lessonCommandService;
    private final LessonQueryService lessonQueryService;
    private final LessonAuditService lessonAuditService;
    private final LessonDocumentPublicationService lessonDocumentPublicationService;
    private final LessonReadinessService lessonReadinessService;

    public Page<LessonResponse> findByTopic(Long topicId, String search, Pageable pageable) {
        return lessonQueryService.findByTopic(topicId, search, pageable);
    }

    public Page<LessonDraftResponse> findDraftLessons(Long userId, Pageable pageable, boolean unfinishedOnly) {
        return lessonQueryService.findDraftLessons(userId, pageable, unfinishedOnly);
    }

    public LessonResponse findById(Long topicId, Long id) {
        return lessonQueryService.findById(topicId, id);
    }

    /**
     * Draft-first создание: {@code POST /topics/{topicId}/lessons} без тела —
     * backend генерирует {@code code}/{@code sortOrder}, создаёт DRAFT
     * ({@code title/description/duration = null}).
     */
    @Transactional
    public LessonResponse create(Long topicId, Long userId) {
        Topic topic = editableStructureService.resolveTopic(topicId, userId);
        Lesson saved = lessonCommandService.createDraft(topic, userId);
        lessonAuditService.recordCreated(saved, userId);
        return lessonQueryService.toResponse(saved);
    }

    @Transactional
    public LessonResponse update(Long topicId, Long id, LessonUpdateRequest request, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(topicId, id, userId);
        Lesson saved = lessonCommandService.update(lesson, request, userId);
        lessonAuditService.recordUpdated(saved, userId);
        return lessonQueryService.toResponse(saved);
    }

    /**
     * Частичное сохранение metadata Draft (PATCH) — presence-семантика.
     */
    @Transactional
    public LessonResponse patch(Long topicId, Long id, LessonPatchRequest request, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(topicId, id, userId);
        Lesson saved = lessonCommandService.patch(lesson, request, userId);
        lessonAuditService.recordUpdated(saved, userId);
        return lessonQueryService.toResponse(saved);
    }

    @Transactional
    public LessonResponse moveToTopic(Long topicId, Long id, Long newTopicId, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(topicId, id, userId);
        Topic newTopic = editableStructureService.resolveTopic(newTopicId, userId);
        Lesson saved = lessonCommandService.moveToTopic(lesson, newTopic, userId);
        lessonAuditService.recordMoved(saved, userId);
        return lessonQueryService.toResponse(saved);
    }

    @Transactional
    public void delete(Long topicId, Long id, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(topicId, id, userId);
        Lesson deleted = lessonCommandService.delete(lesson, userId);
        lessonAuditService.recordDeleted(deleted, userId);
    }

    @Transactional
    public void reorder(Long topicId, ReorderRequest request, Long userId) {
        Topic topic = editableStructureService.resolveTopic(topicId, userId);
        int count = lessonCommandService.reorder(topic, request, userId);
        lessonAuditService.recordReordered(topic, count, userId);
    }

    // ─── Lifecycle (RFC: LESSON_DOCUMENT_RFC, шаги 7, 8) ──────────────

    @Transactional
    public LessonResponse publish(Long topicId, Long id, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(topicId, id, userId);
        LessonDocumentPublicationService.PublicationOutcome outcome =
                lessonDocumentPublicationService.publishWithWarnings(lesson.getId(), userId);
        Lesson saved = outcome.lesson();
        lessonAuditService.recordPublished(saved, userId);
        LessonResponse response = lessonQueryService.toResponse(saved);
        response.setWarnings(outcome.warnings());
        return response;
    }

    @Transactional
    public LessonResponse unpublish(Long topicId, Long id, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(topicId, id, userId);
        Lesson saved = lessonDocumentPublicationService.unpublish(lesson.getId(), userId);
        lessonAuditService.recordUnpublished(saved, userId);
        return lessonQueryService.toResponse(saved);
    }

    @Transactional
    public LessonResponse archive(Long topicId, Long id, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(topicId, id, userId);
        lesson.archive(userId);
        Lesson saved = lessonCommandService.persist(lesson);
        lessonAuditService.recordArchived(saved, userId);
        return lessonQueryService.toResponse(saved);
    }

    @Transactional
    public LessonResponse restore(Long topicId, Long id, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(topicId, id, userId);
        lesson.restore(userId);
        Lesson saved = lessonCommandService.persist(lesson);
        lessonAuditService.recordRestored(saved, userId);
        return lessonQueryService.toResponse(saved);
    }

    // ─── Readiness (MIN_EXERCISES) ────────────────────────────────────

    @Transactional(readOnly = true)
    public LessonReadinessResponse getReadiness(Long topicId, Long id, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(topicId, id, userId);
        return lessonReadinessService.getReadiness(lesson);
    }

    @Transactional
    public LessonReadinessResponse updateReadiness(
            Long topicId, Long id, UpdateLessonReadinessRequest request, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(topicId, id, userId);
        return lessonReadinessService.updateRequirements(lesson, request.getMinExercises(), userId);
    }

    @Transactional
    public LessonReadinessResponse confirmAuthorReadiness(Long topicId, Long id, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(topicId, id, userId);
        return lessonReadinessService.confirmAuthorReadiness(lesson, userId);
    }

    @Transactional
    public LessonReadinessResponse unconfirmAuthorReadiness(Long topicId, Long id, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(topicId, id, userId);
        return lessonReadinessService.unconfirmAuthorReadiness(lesson, userId);
    }
}
