package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.LessonDocumentResponse;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

/**
 * Чтение версионированного документа урока (RFC раздел 10).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class LessonDocumentQueryService {

    private final EducationLessonRepository lessonRepository;
    private final LessonDocumentPersistenceService lessonDocumentPersistenceService;

    public LessonDocumentResponse getDocument(Long lessonId) {
        Lesson lesson = lessonRepository.findByIdAndIsDeletedFalse(lessonId)
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + lessonId));
        LessonDocument draft = lessonDocumentPersistenceService.findActiveDraft(lessonId).orElse(null);
        return toResponse(lesson, draft);
    }

    public LessonDocumentResponse toResponse(Lesson lesson, LessonDocument draft) {
        LessonDocumentResponse response = new LessonDocumentResponse();
        response.setLessonId(lesson.getId());
        response.setPublishedVersion(lesson.getPublishedVersion());
        if (draft != null) {
            LessonDocumentResponse.DraftDocument draftDto = new LessonDocumentResponse.DraftDocument();
            draftDto.setDocumentVersion(draft.getDocumentVersion());
            draftDto.setLockVersion(draft.lockVersion());
            draftDto.setSchemaVersion(draft.getSchemaVersion());
            draftDto.setContent(draft.getContent());
            response.setDraft(draftDto);
        }
        return response;
    }
}