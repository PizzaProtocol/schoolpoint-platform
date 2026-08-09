package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;
import ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus;
import ru.ildar.schoolpoint.education.infrastructure.repository.LessonDocumentRepository;

import java.util.Optional;

/**
 * Единственный персистентный фасад агрегата {@link LessonDocument}.
 * <p>
 * Бизнес-сервисы не знают JPA-репозиторий и не вызывают {@code save}
 * напрямую (конвенция модуля {@code education}).
 */
@Service
@RequiredArgsConstructor
public class LessonDocumentPersistenceService {

    private final LessonDocumentRepository lessonDocumentRepository;

    public LessonDocument save(LessonDocument document) {
        return lessonDocumentRepository.save(document);
    }

    public Optional<LessonDocument> findActiveDraft(Long lessonId) {
        return lessonDocumentRepository
                .findByLessonIdAndStatusAndIsDeletedFalse(lessonId, LessonDocumentStatus.DRAFT);
    }

    public LessonDocument requireActiveDraft(Long lessonId) {
        return findActiveDraft(lessonId)
                .orElseThrow(() -> new NotFoundException("Lesson document draft not found for lesson: " + lessonId));
    }

    public Optional<LessonDocument> findDraftForUpdate(Long lessonId) {
        return lessonDocumentRepository.findActiveDraftForUpdate(lessonId);
    }

    public Optional<LessonDocument> findPublished(Long lessonId, Integer documentVersion) {
        return lessonDocumentRepository
                .findByLessonIdAndDocumentVersionAndStatusAndIsDeletedFalse(lessonId, documentVersion, LessonDocumentStatus.PUBLISHED);
    }

    public LessonDocument requirePublished(Long lessonId, Integer documentVersion) {
        return findPublished(lessonId, documentVersion)
                .orElseThrow(() -> new NotFoundException(
                        "Published lesson document v" + documentVersion + " not found for lesson: " + lessonId));
    }

    public boolean existsDocumentVersion(Long lessonId, Integer documentVersion) {
        return lessonDocumentRepository.existsByLessonIdAndDocumentVersionAndIsDeletedFalse(lessonId, documentVersion);
    }
}