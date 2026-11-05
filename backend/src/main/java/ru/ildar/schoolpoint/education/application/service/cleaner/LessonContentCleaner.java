package ru.ildar.schoolpoint.education.application.service.cleaner;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.education.domain.model.LessonDocument;
import ru.ildar.schoolpoint.education.infrastructure.repository.LessonDocumentRepository;

import java.util.List;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class LessonContentCleaner {

    private static final int BATCH_SIZE = 100;
    private final LessonDocumentRepository lessonDocumentRepository;

    public int cleanDraftReferences(UUID mediaAssetId, String storageKey,
                                    UUID jobId, UUID pipelineInvocationId,
                                    UUID cleanerInvocationId, String workerNodeId) {
        UUID invId = cleanerInvocationId != null ? cleanerInvocationId : UUID.randomUUID();
        long startMs = System.currentTimeMillis();
        int pagesFetched = 0;
        int documentsFetched = 0;
        int draftDocuments = 0;
        int publishedDocuments = 0;
        int documentsModified = 0;
        int documentsWithoutBlocks = 0;
        int documentsWithoutMatchingAsset = 0;
        int updated = 0;
        String result = "SUCCESS";
        String searchKey = storageKey != null ? storageKey : null;

        log.info("LESSON_CLEANER_STARTED jobId={} mediaAssetId={} pipelineInvocationId={} cleanerInvocationId={} workerNodeId={}",
                jobId, mediaAssetId, pipelineInvocationId, invId, workerNodeId);

        try {
            if (searchKey == null || searchKey.isBlank()) {
                result = "SKIPPED_NO_KEY";
                return 0;
            }

            int pageNumber = 0;
            Page<LessonDocument> page;
            do {
                Pageable pageable = PageRequest.of(pageNumber, BATCH_SIZE);
                long queryNanoStart = System.nanoTime();
                page = lessonDocumentRepository.findActiveOrdered(pageable);
                long queryNanoEnd = System.nanoTime();
                long queryDurationMs = (queryNanoEnd - queryNanoStart) / 1_000_000L;

                if (page.getNumberOfElements() == 0) {
                    log.debug("LESSON_CLEANER_PAGE_FETCHED jobId={} mediaAssetId={} pipelineInvocationId={} cleanerInvocationId={} workerNodeId={} pageSequence={} documentsFetched=0 firstDocumentId=null lastDocumentId=null queryDurationMs={} processingDurationMs=0",
                            jobId, mediaAssetId, pipelineInvocationId, invId, workerNodeId, pageNumber + 1, queryDurationMs);
                    break;
                }

                pagesFetched++;
                int pageSequence = pagesFetched;
                List<LessonDocument> docs = page.getContent();
                int pageDocCount = docs.size();
                Long firstDocId = docs.isEmpty() ? null : docs.get(0).getId();
                Long lastDocId = docs.isEmpty() ? null : docs.get(docs.size() - 1).getId();

                long processNanoStart = System.nanoTime();

                for (LessonDocument doc : docs) {
                    documentsFetched++;
                    if (!doc.isDraft()) {
                        publishedDocuments++;
                        continue;
                    }
                    draftDocuments++;
                    JsonNode content = doc.getContent();
                    JsonNode blocks = content.path("blocks");
                    if (!blocks.isArray()) {
                        documentsWithoutBlocks++;
                        continue;
                    }
                    boolean hasMatchingAsset = false;
                    boolean modified = false;
                    for (JsonNode block : blocks) {
                        JsonNode dataNode = block.path("data");
                        if (dataNode.isObject() && dataNode.has("assetId")) {
                            String assetIdVal = dataNode.get("assetId").asText();
                            if (searchKey.equals(assetIdVal)) {
                                hasMatchingAsset = true;
                                ((ObjectNode) dataNode).putNull("assetId");
                                modified = true;
                            }
                        }
                    }
                    if (!hasMatchingAsset) {
                        documentsWithoutMatchingAsset++;
                    }
                    if (modified) {
                        doc.replaceContent(content, 0L);
                        updated++;
                        documentsModified++;
                    }
                }

                long processNanoEnd = System.nanoTime();
                long processingDurationMs = (processNanoEnd - processNanoStart) / 1_000_000L;

                log.debug("LESSON_CLEANER_PAGE_FETCHED jobId={} mediaAssetId={} pipelineInvocationId={} cleanerInvocationId={} workerNodeId={} pageSequence={} documentsFetched={} firstDocumentId={} lastDocumentId={} queryDurationMs={} processingDurationMs={}",
                        jobId, mediaAssetId, pipelineInvocationId, invId, workerNodeId,
                        pageSequence, pageDocCount, firstDocId, lastDocId,
                        queryDurationMs, processingDurationMs);

                pageNumber++;
            } while (page.hasNext());
        } catch (Exception e) {
            result = "FAILURE";
            throw e;
        } finally {
            long endMs = System.currentTimeMillis();
            long durationMs = endMs - startMs;
            log.info("LESSON_CLEANER_FINISHED jobId={} mediaAssetId={} pipelineInvocationId={} cleanerInvocationId={} workerNodeId={} pagesFetched={} documentsFetched={} draftDocuments={} publishedDocuments={} documentsModified={} documentsWithoutBlocks={} documentsWithoutMatchingAsset={} durationMs={} result={}",
                    jobId, mediaAssetId, pipelineInvocationId, invId, workerNodeId,
                    pagesFetched, documentsFetched, draftDocuments, publishedDocuments,
                    documentsModified, documentsWithoutBlocks, documentsWithoutMatchingAsset,
                    durationMs, result);
        }
        return updated;
    }
}
