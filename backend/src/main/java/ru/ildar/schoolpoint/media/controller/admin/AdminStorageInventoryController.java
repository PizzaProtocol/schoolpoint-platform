package ru.ildar.schoolpoint.media.controller.admin;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.education.infrastructure.repository.AdminExerciseAudioDocumentRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.AdminPdfExerciseDocumentRepository;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/admin/media/storage")
@RequiredArgsConstructor
public class AdminStorageInventoryController {

    private final MediaStorage mediaStorage;
    private final MediaAssetRepository mediaAssetRepository;
    private final AdminExerciseAudioDocumentRepository adminExerciseAudioDocumentRepository;
    private final AdminPdfExerciseDocumentRepository adminPdfExerciseDocumentRepository;
    private final ru.ildar.schoolpoint.education.infrastructure.repository.LessonDocumentRepository lessonDocumentRepository;
    private final ru.ildar.schoolpoint.education.application.service.MediaAssetReferenceService mediaAssetReferenceService;

    @GetMapping("/inventory")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).MEDIA_ASSET_VIEW)")
    public ResponseEntity<List<Map<String, Object>>> inventory() {
        MediaStorage.StorageInventory inv = mediaStorage.inventory();
        Map<String, MediaAsset> dbByKey = new HashMap<>();
        try {
            List<String> keys = mediaAssetRepository.findAllStorageKeys();
            if (keys != null && !keys.isEmpty()) {
                List<MediaAsset> assets = mediaAssetRepository.findByStorageKeyIn(keys);
                for (MediaAsset asset : assets) {
                    if (asset.getStorageKey() != null) {
                        dbByKey.put(asset.getStorageKey(), asset);
                    }
                }
            }
        } catch (Exception e) {
            // graceful: proceed with empty DB map
        }

        List<Map<String, Object>> result = new ArrayList<>();
        for (Map.Entry<String, Instant> entry : inv.storedKeys().entrySet()) {
            String key = entry.getKey();
            MediaAsset asset = dbByKey.get(key);
            long physicalSize = mediaStorage.getPhysicalSize(key);

            Map<String, Object> item = new HashMap<>();
            item.put("storageKey", key);
            item.put("lastModified", entry.getValue() != null ? entry.getValue().toString() : null);
            item.put("existsInDb", asset != null);
            item.put("hasActiveReferences", asset != null
                    ? mediaAssetRepository.countReferences(asset.getId()) > 0
                    : Boolean.FALSE);
            item.put("isDeleted", asset != null && asset.isDeleted());
            item.put("sizeBytes", asset != null ? asset.getSizeBytes() : physicalSize >= 0 ? physicalSize : null);
            item.put("originalName", asset != null ? asset.getOriginalName() : null);
            item.put("assetType", asset != null ? asset.getAssetType().name() : null);
            item.put("status", asset != null
                    ? (asset.isDeleted() ? "DELETED"
                            : asset.getOrphanedAt() != null ? "PENDING_DELETE"
                            : "ACTIVE")
                    : "UNKNOWN");
            item.put("assetId", asset != null ? asset.getId() : null);
            item.put("shard", shardOf(key));
            item.put("mimeType", asset != null ? asset.getMimeType() : null);
            item.put("physicalSizeBytes", physicalSize >= 0 ? physicalSize : null);
            item.put("sizeMismatch", asset != null && physicalSize >= 0
                    && !Objects.equals(asset.getSizeBytes(), physicalSize));

            // Step 2 — real usage count (direct FK + JSONB lesson refs)
            int directRef = asset != null ? mediaAssetRepository.countReferences(asset.getId()) : 0;
            boolean jsonbRef = asset != null ? mediaAssetReferenceService.isReferenced(key) : false;
            item.put("usageCount", directRef + (jsonbRef ? 1 : 0));

            // Step 2 — associated entities (lesson + exercise links)
            List<String> entities = new ArrayList<>();
            if (asset != null && asset.getLesson() != null && asset.getLesson().getId() != null) {
                entities.add("LESSON:" + asset.getLesson().getId());
            }
            if (asset != null && asset.getId() != null) {
                List<ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity> audioDocs =
                        adminExerciseAudioDocumentRepository.findActiveByMediaAssetIds(List.of(asset.getId()));
                for (var d : audioDocs) {
                    if (d != null && d.getTitle() != null) entities.add("AUDIO_EXERCISE:" + d.getTitle());
                }
                List<ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity> pdfDocs =
                        adminPdfExerciseDocumentRepository.findActiveByMediaAssetIds(List.of(asset.getId()));
                for (var d : pdfDocs) {
                    if (d != null && d.getTitle() != null) entities.add("PDF_EXERCISE:" + d.getTitle());
                }
            }
            item.put("associatedEntities", entities);

            // Step 5 — resolve parent lesson (direct FK + JSONB LessonDocument).
            // If a file touches multiple lessons, return the first by lesson.id ASC as a
            // convenient "primary" representation; it does NOT replace associatedEntities,
            // which always holds all related lessons.
            Long resolvedLessonId = null;
            String resolvedLessonTitle = null;
            if (asset != null) {
                if (asset.getLesson() != null && asset.getLesson().getId() != null) {
                    resolvedLessonId = asset.getLesson().getId();
                    resolvedLessonTitle = asset.getLesson().getTitle();
                } else if (lessonDocumentRepository != null && mediaAssetReferenceService != null) {
                    try {
                        String fragment = mediaAssetReferenceService.fragmentFor(key);
                        List<ru.ildar.schoolpoint.education.domain.model.LessonDocument> docs =
                                lessonDocumentRepository.findActiveByStorageKey(fragment);
                        if (docs != null && !docs.isEmpty()) {
                        // Defensive mutable copy: repository may return read-only / immutable view.
                        List<ru.ildar.schoolpoint.education.domain.model.LessonDocument> sorted =
                                docs != null ? new java.util.ArrayList<>(docs) : java.util.Collections.emptyList();
                        sorted.sort(Comparator.comparingLong(d ->
                                d.getLesson() != null && d.getLesson().getId() != null ? d.getLesson().getId() : Long.MAX_VALUE));
                        ru.ildar.schoolpoint.education.domain.model.LessonDocument firstDoc = sorted.get(0);
                        if (firstDoc.getLesson() != null) {
                                resolvedLessonId = firstDoc.getLesson().getId();
                                resolvedLessonTitle = firstDoc.getLesson().getTitle();
                            }
                        }
                    } catch (Exception e) {
                        // Log critical DB / system failures rather than masking silently.
                        org.slf4j.LoggerFactory.getLogger(AdminStorageInventoryController.class)
                                .error("Failed to resolve JSONB lesson for storageKey={}: {}", key, e.getMessage(), e);
                    }
                }
                if (resolvedLessonId == null && asset.getId() != null) {
                    // Third fallback: exercise references (audio / PDF) -> exercise -> lesson
                    try {
                        // Note: Exercise model does not expose getLesson(); derive the lesson
                        // through the media asset that the exercise document references.
                        List<ru.ildar.schoolpoint.education.domain.model.Lesson> exerciseLessons = new ArrayList<>();
                        List<ExerciseAudioDocumentEntity> audioDocs = adminExerciseAudioDocumentRepository.findActiveByMediaAssetIds(List.of(asset.getId()));
                        for (ExerciseAudioDocumentEntity doc : audioDocs) {
                            if (doc != null && doc.getMediaAsset() != null && doc.getMediaAsset().getLesson() != null && doc.getMediaAsset().getLesson().getId() != null) {
                                exerciseLessons.add(doc.getMediaAsset().getLesson());
                            }
                        }
                        List<PdfExerciseDocumentEntity> pdfDocs = adminPdfExerciseDocumentRepository.findActiveByMediaAssetIds(List.of(asset.getId()));
                        for (PdfExerciseDocumentEntity doc : pdfDocs) {
                            if (doc != null && doc.getMediaAsset() != null && doc.getMediaAsset().getLesson() != null && doc.getMediaAsset().getLesson().getId() != null) {
                                exerciseLessons.add(doc.getMediaAsset().getLesson());
                            }
                        }
                        if (!exerciseLessons.isEmpty()) {
                            exerciseLessons.sort(Comparator.comparingLong(l -> l.getId() != null ? l.getId() : Long.MAX_VALUE));
                            ru.ildar.schoolpoint.education.domain.model.Lesson firstLesson = exerciseLessons.get(0);
                            resolvedLessonId = firstLesson.getId();
                            resolvedLessonTitle = firstLesson.getTitle();
                        }
                    } catch (Exception e) {
                        org.slf4j.LoggerFactory.getLogger(AdminStorageInventoryController.class)
                                .error("Failed to resolve exercise lesson for storageKey={}: {}", key, e.getMessage(), e);
                    }
                }
            }
            item.put("lessonId", resolvedLessonId);
            item.put("lessonTitle", resolvedLessonTitle);

            // Step 3 — full registry contract (fileStatus, format, updatedAt)
            item.put("fileStatus", physicalSize < 0 ? "MISSING" : "FOUND");
            item.put("format", asset != null ? (asset.getMimeType() != null ? asset.getMimeType() : asset.getAssetType() != null ? asset.getAssetType().name() : null) : null);
            item.put("updatedAt", asset != null ? asset.getUpdatedAt() != null ? asset.getUpdatedAt().toString() : null : null);
            item.put("createdAt", asset != null ? asset.getCreatedAt() != null ? asset.getCreatedAt().toString() : entry.getValue() != null ? entry.getValue().toString() : null : null);
            result.add(item);
        }
        return ResponseEntity.ok(result);
    }

    private static String shardOf(String key) {
        if (key == null || key.length() < 2) return "—";
        return key.substring(0, 2);
    }
}
