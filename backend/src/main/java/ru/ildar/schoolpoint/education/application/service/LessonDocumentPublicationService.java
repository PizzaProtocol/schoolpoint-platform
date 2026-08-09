package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.LessonDocumentUpdateRequest;
import ru.ildar.schoolpoint.education.domain.document.BlockAssetKeys;
import ru.ildar.schoolpoint.education.domain.document.BlockDefinition;
import ru.ildar.schoolpoint.education.domain.document.BlockNormalizer;
import ru.ildar.schoolpoint.education.domain.document.BlockRegistry;
import ru.ildar.schoolpoint.education.domain.document.BlockType;
import ru.ildar.schoolpoint.education.domain.document.MeaningfulContentPolicy;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;
import ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.media.application.service.MediaAssetOwnershipGuard;

import java.util.UUID;

/**
 * Публикация/снятие с публикации документа урока (RFC разделы 8, 9).
 * <p>
 * Publish — внутри одной транзакции:
 * {@code SELECT lesson FOR UPDATE} → стабильный Draft → validation →
 * no-op check → immutable PUBLISHED-строка → {@code lesson.published_version/
 * snapshot_id/status}.
 * <p>
 * Unpublish: {@code published_version = NULL} (и {@code snapshot_id}),
 * PUBLISHED-строка остаётся историческим снапшотом.
 */
@Service
@RequiredArgsConstructor
public class LessonDocumentPublicationService {

    private final EducationLessonRepository lessonRepository;
    private final LessonDocumentPersistenceService lessonDocumentPersistenceService;
    private final LessonDocumentValidationService lessonDocumentValidationService;
    private final MediaAssetOwnershipGuard mediaAssetOwnershipGuard;

    @Transactional
    public Lesson publish(Long lessonId, Long userId) {
        Lesson lesson = requireLessonForUpdate(lessonId);
        lesson.ensureEditable();

        LessonDocument draft = lessonDocumentPersistenceService.requireActiveDraft(lessonId);

        lessonDocumentValidationService.validateContent(draft.getContent());
        mediaAssetOwnershipGuard.assertOwnedByLesson(lessonId, BlockAssetKeys.extract(draft.getContent()));
        validatePublishRules(draft.getContent());
        assertNoPendingChanges(lesson, draft);

        LessonDocument published = new LessonDocument(lesson, draft.getDocumentVersion(),
                draft.getSchemaVersion(), LessonDocumentStatus.PUBLISHED,
                draft.getContent().deepCopy(), userId);
        lessonDocumentPersistenceService.save(published);

        lesson.publish(draft.getDocumentVersion(), UUID.randomUUID(), userId);
        return lessonRepository.save(lesson);
    }

    @Transactional
    public Lesson unpublish(Long lessonId, Long userId) {
        Lesson lesson = requireLessonForUpdate(lessonId);
        lesson.unpublish(userId);
        return lessonRepository.save(lesson);
    }

    private void validatePublishRules(JsonNode content) {
        JsonNode blocks = content.path("blocks");
        if (!blocks.isArray()) {
            throw new BusinessException("Document content is not a valid document");
        }
        boolean hasMeaningful = false;
        for (JsonNode block : blocks) {
            BlockType type = BlockRegistry.lookupType(block.path("type").asText());
            if (type != null) {
                BlockDefinition definition = BlockRegistry.definition(type);
                if (!definition.publishable()) {
                    throw new BusinessException("Block is not publishable: " + type);
                }
            }
            hasMeaningful |= MeaningfulContentPolicy.isMeaningful(block);
        }
        if (!hasMeaningful) {
            throw new BusinessException("Cannot publish: document must contain at least one meaningful block");
        }
    }

    private void assertNoPendingChanges(Lesson lesson, LessonDocument draft) {
        if (lesson.getPublishedVersion() != null && lesson.getPublishedVersion().equals(draft.getDocumentVersion())) {
            throw new BusinessException("No changes to publish: draft v" + draft.getDocumentVersion()
                    + " matches the published version");
        }
    }

    private Lesson requireLessonForUpdate(Long lessonId) {
        return lessonRepository.findByIdForUpdate(lessonId)
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + lessonId));
    }
}