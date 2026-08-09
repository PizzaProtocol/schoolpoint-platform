package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.OptimisticLockingConflictException;
import ru.ildar.schoolpoint.education.application.dto.LessonDocumentUpdateRequest;
import ru.ildar.schoolpoint.education.domain.document.BlockAssetKeys;
import ru.ildar.schoolpoint.education.domain.document.BlockNormalizer;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;
import ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.media.application.service.MediaAssetOwnershipGuard;

/**
 * Командный конвейер черновика {@link LessonDocument}: валидация →
 * нормализация → мутация → персистентность (RFC разделы 5, 9, 10).
 * <p>
 * Свойства:
 * <ul>
 *   <li>черновик — одна mutable-строка на урок (PESSIMISTIC_WRITE при
 *       конкурентном сохранении, чтобы не плодить два v1);</li>
 *   <li>оптимистичная синхронизация по {@code expectedDocumentVersion}:
 *       расхождение с актуальным черновиком → 409;</li>
 *   <li>PUBLISHED-строки immutable — заменяются только сменой статуса;</li>
 *   <li>ARCHIVED урок не редактируется (см. {@link Lesson#ensureEditable()}).</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class LessonDocumentCommandService {

    private static final int INITIAL_DOCUMENT_VERSION = 1;
    private static final int CURRENT_SCHEMA_VERSION = 1;

    private final EducationLessonRepository lessonRepository;
    private final LessonDocumentPersistenceService lessonDocumentPersistenceService;
    private final LessonDocumentValidationService lessonDocumentValidationService;
    private final MediaAssetOwnershipGuard mediaAssetOwnershipGuard;

    @Transactional
    public LessonDocument saveDraft(Long lessonId, LessonDocumentUpdateRequest request, Long userId) {
        Lesson lesson = requireActiveLesson(lessonId);
        lesson.ensureEditable();

        JsonNode content = request.getContent().deepCopy();
        lessonDocumentValidationService.validateContent(content);
        BlockNormalizer.normalize(content);
        mediaAssetOwnershipGuard.assertOwnedByLesson(lessonId, BlockAssetKeys.extract(content));

        LessonDocument draft = lessonDocumentPersistenceService.findDraftForUpdate(lessonId)
                .map(existing -> updateDraft(existing, request, content, userId))
                .orElseGet(() -> createDraft(lesson, request, content, userId));

        return lessonDocumentPersistenceService.save(draft);
    }

    private LessonDocument updateDraft(LessonDocument draft, LessonDocumentUpdateRequest request,
                                       JsonNode content, Long userId) {
        if (!draft.getDocumentVersion().equals(request.getExpectedDocumentVersion())) {
            throw new OptimisticLockingConflictException(
                    "Expected document version " + request.getExpectedDocumentVersion()
                            + " but current draft is v" + draft.getDocumentVersion());
        }
        draft.replaceContent(content, userId);
        return draft;
    }

    private LessonDocument createDraft(Lesson lesson, LessonDocumentUpdateRequest request,
                                       JsonNode content, Long userId) {
        if (request.getExpectedDocumentVersion() != null) {
            throw new OptimisticLockingConflictException(
                    "No draft exists yet (expected version " + request.getExpectedDocumentVersion() + ")");
        }
        return new LessonDocument(lesson, INITIAL_DOCUMENT_VERSION, CURRENT_SCHEMA_VERSION,
                LessonDocumentStatus.DRAFT, content, userId);
    }

    private Lesson requireActiveLesson(Long lessonId) {
        return lessonRepository.findByIdAndIsDeletedFalse(lessonId)
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + lessonId));
    }
}