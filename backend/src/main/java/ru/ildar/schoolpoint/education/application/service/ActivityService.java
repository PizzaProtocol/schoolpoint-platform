package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityResponse;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Lesson;

/**
 * Оркестрационный Application Service над {@link Activity}.
 * <p>
 * Координирует только выполнение use case'ов и не содержит ни бизнес-
 * алгоритмов, ни технических деталей:
 * <ul>
 *   <li>{@link EditableStructureService} — разрешение рабочей структуры (ADR-014)</li>
 *   <li>{@link ActivityCommandService} — все команды (валидация, мутация, персистентность, лог)</li>
 *   <li>{@link ActivityQueryService} — построение {@link ActivityResponse}</li>
 *   <li>{@link ActivityAuditService} — аудит</li>
 * </ul>
 * <p>
 * Сервис не знает о JPA, не содержит {@code log.info(...)}, не вызывает
 * инфраструктурные helper-классы.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ActivityService {

    private final EditableStructureService editableStructureService;
    private final ActivityCommandService activityCommandService;
    private final ActivityQueryService activityQueryService;
    private final ActivityAuditService activityAuditService;

    public Page<ActivityResponse> findByLesson(Long lessonId, String search, Pageable pageable) {
        return activityQueryService.findByLesson(lessonId, search, pageable);
    }

    public ActivityResponse findById(Long lessonId, Long id) {
        return activityQueryService.findById(lessonId, id);
    }

    @Transactional
    public ActivityResponse create(Long lessonId, ActivityCreateRequest request, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(lessonId, userId);
        Activity saved = activityCommandService.create(lesson, request, userId);
        activityAuditService.recordCreated(saved, userId);
        return activityQueryService.toResponse(saved);
    }

    @Transactional
    public ActivityResponse update(Long lessonId, Long id, ActivityUpdateRequest request, Long userId) {
        Activity activity = editableStructureService.resolveActivity(lessonId, id, userId);
        Activity saved = activityCommandService.update(activity, request, userId);
        activityAuditService.recordUpdated(saved, userId);
        return activityQueryService.toResponse(saved);
    }

    @Transactional
    public void delete(Long lessonId, Long id, Long userId) {
        Activity activity = editableStructureService.resolveActivity(lessonId, id, userId);
        Activity deleted = activityCommandService.delete(activity, userId);
        activityAuditService.recordDeleted(deleted, userId);
    }

    @Transactional
    public void reorder(Long lessonId, ReorderRequest request, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(lessonId, userId);
        int count = activityCommandService.reorder(lesson, request, userId);
        activityAuditService.recordReordered(lesson, count, userId);
    }
}