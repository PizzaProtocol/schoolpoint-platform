package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.LessonPublishWarning;
import ru.ildar.schoolpoint.education.domain.document.BlockAssetKeys;
import ru.ildar.schoolpoint.education.domain.document.BlockDefinition;
import ru.ildar.schoolpoint.education.domain.document.BlockNormalizer;
import ru.ildar.schoolpoint.education.domain.document.BlockRegistry;
import ru.ildar.schoolpoint.education.domain.document.BlockType;
import ru.ildar.schoolpoint.education.domain.document.MeaningfulContentPolicy;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;
import ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus;
import ru.ildar.schoolpoint.education.domain.model.LessonStatus;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

import java.util.ArrayList;
import java.util.List;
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
    private final LessonDocumentAssetValidationService lessonDocumentAssetValidationService;

    @Transactional
    public Lesson publish(Long lessonId, Long userId) {
        return publishWithWarnings(lessonId, userId).lesson();
    }

    /**
     * Publish and return non-blocking diagnostics (for example a YouTube
     * video with {@code embeddable: false}). Warnings never prevent publish.
     */
    @Transactional
    public PublicationOutcome publishWithWarnings(Long lessonId, Long userId) {
        Lesson lesson = requireLessonForUpdate(lessonId);
        lesson.ensureEditable();
        if (lesson.getStatus() == LessonStatus.ARCHIVED) {
            throw new BusinessException("Cannot publish archived lesson");
        }

        LessonDocument draft = lessonDocumentPersistenceService.requireActiveDraft(lessonId);

        // Old drafts (and old clients) may predate the additive YouTube
        // fields. Normalize a copy first so publish validates the same
        // canonical shape that is stored in the immutable snapshot.
        JsonNode content = draft.getContent().deepCopy();
        BlockNormalizer.normalize(content);
        lessonDocumentValidationService.validateContent(content);
        lessonDocumentAssetValidationService.validateReferences(lessonId, BlockAssetKeys.extractTyped(content));
        List<LessonPublishWarning> warnings = validatePublishRules(content);
        assertNoPendingChanges(lesson, draft);

        LessonDocument published = new LessonDocument(lesson, draft.getDocumentVersion(),
                draft.getSchemaVersion(), LessonDocumentStatus.PUBLISHED,
                content, userId);
        lessonDocumentPersistenceService.save(published);

        lesson.publish(draft.getDocumentVersion(), UUID.randomUUID(), userId);
        return new PublicationOutcome(lessonRepository.save(lesson), List.copyOf(warnings));
    }

    @Transactional
    public Lesson unpublish(Long lessonId, Long userId) {
        Lesson lesson = requireLessonForUpdate(lessonId);
        lesson.unpublish(userId);
        return lessonRepository.save(lesson);
    }

    private List<LessonPublishWarning> validatePublishRules(JsonNode content) {
        JsonNode blocks = content.path("blocks");
        if (!blocks.isArray()) {
            throw new BusinessException("Document content is not a valid document");
        }
        boolean hasMeaningful = false;
        List<LessonPublishWarning> warnings = new ArrayList<>();
        for (JsonNode block : blocks) {
            BlockType type = BlockRegistry.lookupType(block.path("type").asText());
            if (type != null) {
                BlockDefinition definition = BlockRegistry.definition(type);
                if (!definition.publishable()) {
                    throw new BusinessException("Block is not publishable: " + type);
                }
                if (type == BlockType.YOUTUBE) {
                    JsonNode data = block.path("data");
                    String videoId = data.path("videoId").asText("");
                    if (videoId.isBlank()) {
                        throw new BusinessException("Cannot publish: YouTube block requires a non-empty videoId");
                    }
                    // There is no server-side YouTube embeddability probe in
                    // this module. `embeddable` is therefore only a
                    // non-authoritative diagnostic cache: a cached false
                    // emits a warning and must never block publication.
                    if (data.path("embeddable").isBoolean() && !data.path("embeddable").asBoolean()) {
                        warnings.add(new LessonPublishWarning(
                                "YOUTUBE_NOT_EMBEDDABLE",
                                block.path("id").asText(null),
                                "YouTube video " + videoId + " is not embeddable; publishing is allowed"));
                    }
                }
            }
            hasMeaningful |= MeaningfulContentPolicy.isMeaningful(block);
        }
        if (!hasMeaningful) {
            throw new BusinessException("Cannot publish: document must contain at least one meaningful block");
        }
        return warnings;
    }

    public record PublicationOutcome(Lesson lesson, List<LessonPublishWarning> warnings) {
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
