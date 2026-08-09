package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.dto.LessonDocumentResponse;
import ru.ildar.schoolpoint.education.application.dto.LessonDocumentUpdateRequest;

/**
 * Оркестрационный Application Service над {@code lesson_document}.
 * <p>
 * Конвенция модуля {@code education}: оркестратор (единственный
 * {@code @Transactional} потребитель) делегирует детали командам и запросам;
 * сервис не знает о JPA.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class LessonDocumentService {

    private final LessonDocumentQueryService lessonDocumentQueryService;
    private final LessonDocumentCommandService lessonDocumentCommandService;
    private final LessonAuditService lessonAuditService;

    public LessonDocumentResponse getDocument(Long lessonId) {
        return lessonDocumentQueryService.getDocument(lessonId);
    }

    @Transactional
    public LessonDocumentResponse saveDraft(Long lessonId, LessonDocumentUpdateRequest request, Long userId) {
        var saved = lessonDocumentCommandService.saveDraft(lessonId, request, userId);
        lessonAuditService.recordDraftSaved(saved.getLesson(), saved.getDocumentVersion(), userId);
        return lessonDocumentQueryService.toResponse(saved.getLesson(), saved);
    }
}