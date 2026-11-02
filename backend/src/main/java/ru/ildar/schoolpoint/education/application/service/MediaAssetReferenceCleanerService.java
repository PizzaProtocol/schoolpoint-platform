package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;
import ru.ildar.schoolpoint.education.infrastructure.repository.LessonDocumentRepository;
import ru.ildar.schoolpoint.media.application.service.ReferenceCounts;

import java.util.List;

@Slf4j
@Service
public class MediaAssetReferenceCleanerService {

    private final LessonDocumentRepository lessonDocumentRepository;
    private final MediaAssetReferenceService mediaAssetReferenceService;
    private final ObjectMapper mapper;

    public MediaAssetReferenceCleanerService(LessonDocumentRepository lessonDocumentRepository,
                                              MediaAssetReferenceService mediaAssetReferenceService,
                                              ObjectMapper mapper) {
        this.lessonDocumentRepository = lessonDocumentRepository;
        this.mediaAssetReferenceService = mediaAssetReferenceService;
        this.mapper = mapper;
    }

    /**
     * Clean only allowed DRAFT JSONB references to a media asset.
     * PDF/Audio dependencies are not modified: their FK references remain
     * and must be counted via {@link ReferenceCounts} to block hard delete.
     *
     * <p>Uses REQUIRED (joins parent transaction) per Transactional Cleanup — REQUIRED.
     * The parent hard-delete transaction (AdminMediaAssetHardDeleteService) controls rollback:
     * if the asset still has blocking references after cleaning, the parent transaction rolls
     * back, which also rolls back any DRAFT JSONB changes made by this cleaner. The
     * independent conflict audit remains saved via MediaAssetConflictAuditService
     * (REQUIRES_NEW, unaffected by rollback).
     */
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.REQUIRED)
    public CleanResult cleanDependencies(String storageKey, Long userId) {
        int pdfCleaned = 0;   // no longer performed; kept for CleanResult contract compatibility
        int audioCleaned = 0;  // no longer performed
        int lessonCleaned = 0;
        Long adminId = userId;

        List<LessonDocument> docs = lessonDocumentRepository.findActiveByStorageKey(
                mediaAssetReferenceService.fragmentFor(storageKey));
        for (LessonDocument doc : docs) {
            if (doc.isPublished()) {
                // ADR B: PUBLISHED snapshots are immutable; skip without attempting replaceContent.
                continue;
            }
            if (!doc.isDraft()) {
                // Unknown / unsupported status — do not modify per domain rules.
                log.warn("Skipping LessonDocument {} with unsupported status {} for asset {}",
                        doc.getId(), doc.getStatus(), storageKey);
                continue;
            }
            JsonNode newContent = removeBlockReference(doc.getContent(), storageKey);
            if (!newContent.equals(doc.getContent())) {
                doc.replaceContent(newContent, adminId);
                lessonDocumentRepository.save(doc);
                lessonCleaned++;
            }
        }
        return new CleanResult(pdfCleaned, audioCleaned, lessonCleaned);
    }

    private JsonNode removeBlockReference(JsonNode content, String storageKey) {
        if (content == null) {
            return null;
        }
        if (!content.isObject()) {
            return content;
        }
        JsonNode blocksNode = content.path("blocks");
        if (blocksNode == null || !blocksNode.isArray()) {
            return content;
        }
        ArrayNode blocks = (ArrayNode) blocksNode;
        ArrayNode newBlocks = mapper.createArrayNode();
        boolean changed = false;
        for (JsonNode block : blocks) {
            if (block == null || !block.isObject()) {
                newBlocks.add(block);
                continue;
            }
            JsonNode copy = block.deepCopy();
            JsonNode data = copy.path("data");
            if (data != null && data.isObject()) {
                JsonNode assetIdNode = data.path("assetId");
                if (!assetIdNode.isMissingNode() && assetIdNode.isTextual()
                        && storageKey.equals(assetIdNode.asText(""))) {
                    ((ObjectNode) data).remove("assetId");
                    changed = true;
                }
            }
            newBlocks.add(copy);
        }
        if (!changed) {
            return content;
        }
        ObjectNode updatedContent = (ObjectNode) content.deepCopy();
        updatedContent.set("blocks", newBlocks);
        return updatedContent;
    }
}
