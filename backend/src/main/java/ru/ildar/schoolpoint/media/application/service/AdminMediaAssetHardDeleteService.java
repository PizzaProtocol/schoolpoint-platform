package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;
import ru.ildar.schoolpoint.common.exception.StorageConflictException;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.StringAuditDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.service.CleanResult;
import ru.ildar.schoolpoint.education.application.service.MediaAssetReferenceCleanerService;
import ru.ildar.schoolpoint.education.application.service.MediaAssetReferenceService;
import ru.ildar.schoolpoint.education.infrastructure.repository.LessonDocumentRepository;
import ru.ildar.schoolpoint.media.infrastructure.storage.LocalFileStorage;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.List;
import java.util.stream.Collectors;
import jakarta.persistence.EntityManager;

/**
 * Performs forced physical removal of a {@link MediaAsset} after a complete dependency check.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AdminMediaAssetHardDeleteService {

    private final MediaAssetRepository mediaAssetRepository;
    private final LocalFileStorage mediaStorage;
    private final Audit audit;
    private final MediaAssetConflictAuditService conflictAuditService;
    private final MediaAssetReferenceCleanerService referenceCleaner;
    private final LessonDocumentRepository lessonDocumentRepository;
    private final MediaAssetReferenceService mediaAssetReferenceService;
    private final ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort pdfDocumentPort;
    private final ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort audioDocumentPort;
    private final EntityManager entityManager;

    /** Internal holder for per-asset results between Bulk Delete Phase 2 and Phase 3. */
    private record BulkPhaseResult(
            ReferenceCounts referencesBefore,
            CleanResult cleanResult,
            ReferenceCounts referencesAfter) {}

    // ===================== Single asset deletion =====================

    @Transactional
    public Map<String, Object> delete(Long id, String reason, String details, CurrentUser currentUser) {
        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_HARD_DELETE_REQUESTED,
                        "MEDIA_ASSET", String.valueOf(id), null,
                        new StringAuditDetails("{\"reason\":\"" + (reason != null ? reason : "") + "\",\"details\":\"" + (details != null ? details : "") + "\"}"))
                .by(currentUser != null ? currentUser.id() : null,
                        currentUser != null ? currentUser.username() : "Системный администратор",
                        currentUser != null ? currentUser.displayName() : "Системный администратор",
                        null)
                .commit();
        var asset = mediaAssetRepository.findByIdWithLock(id)
                .orElseThrow(() -> new IllegalArgumentException("Asset not found: " + id));

        ReferenceCounts before = countTotalReferences(id, asset.getStorageKey());
        CleanResult cleanedResult = new CleanResult(0, 0, 0);
        if (before.totalReferences() > 0) {
            cleanedResult = cleanDependenciesWithSafeDocCleanup(id, asset.getStorageKey(), currentUser != null ? currentUser.id() : null);
        }

        ReferenceCounts after = countTotalReferences(id, asset.getStorageKey());
        int totalBefore = before.totalReferences();
        int totalAfter = after.totalReferences();
        boolean blocked = totalAfter > 0;

        if (blocked) {
            int softDeleted = cleanedResult.pdfCleaned() + cleanedResult.audioCleaned();
            int referencesCleaned = cleanedResult.lessonCleaned();
            conflictAuditService.persistConflictAudit(id, asset.getStorageKey(), reason, totalAfter, details, currentUser);
            throw new StorageConflictException(
                    "Deletion blocked: file " + id
                            + " still has active references (" + totalAfter
                            + ") after forced cleanup attempt.",
                    Map.of(
                            "fileId", id,
                            "references", totalAfter,
                            "pdfReferences", after.pdfReferences(),
                            "audioReferences", after.audioReferences(),
                            "lessonReferences", after.lessonReferences(),
                            "softDeleted", softDeleted,
                            "referencesCleaned", referencesCleaned
                    )
            );
        }

        asset.markDeleted(currentUser != null ? currentUser.id() : null);
        mediaAssetRepository.save(asset);
        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_SOFT_DELETED,
                        "MEDIA_ASSET", String.valueOf(id), asset.getOriginalName(),
                        new StringAuditDetails("{\"reason\":\"" + (reason != null ? reason : "") + "\",\"details\":\"" + (details != null ? details : "") + "\"}"))
                .by(currentUser != null ? currentUser.id() : null,
                        currentUser != null ? currentUser.username() : "Системный администратор",
                        currentUser != null ? currentUser.displayName() : "Системный администратор",
                        null)
                .commit();

        // Physical deletion: delete file, confirm absence, then delete DB row
        mediaStorage.delete(asset.getStorageKey());
        if (mediaStorage.exists(asset.getStorageKey())) {
            throw new IllegalStateException("Physical file deletion failed: storage key still present after delete attempt: "
                    + asset.getStorageKey());
        }
        mediaAssetRepository.delete(asset);

        int softDeleted = cleanedResult.pdfCleaned() + cleanedResult.audioCleaned();
        int referencesCleaned = cleanedResult.lessonCleaned();
        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_DELETED,
                        "MEDIA_ASSET", String.valueOf(id), asset.getStorageKey(),
                        new StringAuditDetails("reason=" + reason + (details != null ? ";details=" + details : "")
                                + ";state=DELETED_PHYSICALLY;references_before=" + totalBefore
                                + ";references_after=0;soft_deleted=" + softDeleted
                                + ";references_cleaned=" + referencesCleaned + ";file_deleted=true"))
                .by(currentUser != null ? currentUser.id() : null,
                        currentUser != null ? currentUser.username() : "Системный администратор",
                        currentUser != null ? currentUser.displayName() : "Системный администратор",
                        null)
                .commit();
        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_HARD_DELETED,
                        "MEDIA_ASSET", String.valueOf(id), asset.getOriginalName(),
                        new StringAuditDetails("{\"reason\":\"" + (reason != null ? reason : "") + "\",\"state\":\"PHYSICALLY_DELETED\"}"))
                .by(currentUser != null ? currentUser.id() : null,
                        currentUser != null ? currentUser.username() : "Системный администратор",
                        currentUser != null ? currentUser.displayName() : "Системный администратор",
                        null)
                .commit();

        return Map.of("deleted", id);
    }

    // ===================== Bulk asset deletion =====================

    @Transactional
    public Map<String, Object> bulkDelete(List<Long> ids, String reason, String details, CurrentUser currentUser) {
        if (ids == null || ids.isEmpty()) {
            throw new IllegalArgumentException("Ids must not be empty");
        }
        List<Long> distinctSorted = ids.stream()
                .filter(id -> id != null)
                .distinct()
                .sorted()
                .collect(Collectors.toList());
        if (distinctSorted.isEmpty()) {
            throw new IllegalArgumentException("No valid ids provided");
        }
        // Phase 1: Lock all assets in deterministic order
        Map<Long, ru.ildar.schoolpoint.media.domain.model.MediaAsset> lockedAssets = new LinkedHashMap<>();
        for (Long id : distinctSorted) {
            var asset = mediaAssetRepository.findByIdWithLock(id)
                    .orElseThrow(() -> new IllegalArgumentException("Asset not found: " + id));
            lockedAssets.put(id, asset);
        }
        // Phase 2: Validate dependencies and perform permitted DRAFT cleanup.
        // No physical file deletion occurs before all assets pass validation.
        Map<Long, BulkPhaseResult> phaseResults = new LinkedHashMap<>();
        for (Map.Entry<Long, ru.ildar.schoolpoint.media.domain.model.MediaAsset> entry : lockedAssets.entrySet()) {
            Long id = entry.getKey();
            var asset = entry.getValue();
            ReferenceCounts before = countTotalReferences(id, asset.getStorageKey());
            int totalBefore = before.totalReferences();
            CleanResult cleanedResult = new CleanResult(0, 0, 0);
            if (totalBefore > 0) {
                cleanedResult = cleanDependenciesWithSafeDocCleanup(id, asset.getStorageKey(), currentUser != null ? currentUser.id() : null);
            }
            ReferenceCounts after = countTotalReferences(id, asset.getStorageKey());
            int totalAfter = after.totalReferences();
            if (totalAfter > 0) {
                int softDeleted = cleanedResult.pdfCleaned() + cleanedResult.audioCleaned();
                int referencesCleaned = cleanedResult.lessonCleaned();
                conflictAuditService.persistConflictAudit(id, asset.getStorageKey(), reason, totalAfter, details, currentUser);
                throw new StorageConflictException(
                        "Deletion blocked: file " + id
                                + " still has active references (" + totalAfter
                                + ") after forced cleanup attempt.",
                        Map.of(
                                "fileId", id,
                                "references", totalAfter,
                                "pdfReferences", after.pdfReferences(),
                                "audioReferences", after.audioReferences(),
                                "lessonReferences", after.lessonReferences(),
                                "softDeleted", softDeleted,
                                "referencesCleaned", referencesCleaned
                        )
                );
            }
            phaseResults.put(id, new BulkPhaseResult(before, cleanedResult, after));
        }
        // Phase 3: Deletion (all validated, all locked) — use saved Phase 2 results
        int deleted = 0;
        for (Map.Entry<Long, ru.ildar.schoolpoint.media.domain.model.MediaAsset> entry : lockedAssets.entrySet()) {
            Long id = entry.getKey();
            var asset = entry.getValue();
            BulkPhaseResult phase = phaseResults.get(id);
            if (phase == null) {
                throw new IllegalStateException("Phase 2 result missing for asset " + id);
            }
            int refsTotalBefore = phase.referencesBefore().totalReferences();
            int softDeleted = phase.cleanResult().pdfCleaned() + phase.cleanResult().audioCleaned();
            int referencesCleaned = phase.cleanResult().lessonCleaned();
            asset.markDeleted(currentUser != null ? currentUser.id() : null);
            mediaAssetRepository.save(asset);
            audit.record()
                    .custom(AuditEventType.MEDIA_ASSET_SOFT_DELETED,
                            "MEDIA_ASSET", String.valueOf(id), asset.getOriginalName(),
                            new StringAuditDetails("{\"reason\":\"" + (reason != null ? reason : "") + "\"}"))
                    .by(currentUser != null ? currentUser.id() : null,
                        currentUser != null ? currentUser.username() : "Системный администратор",
                        currentUser != null ? currentUser.displayName() : "Системный администратор",
                        null)
                    .commit();

            // Physical deletion for bulk: confirm absence before DB removal
            mediaStorage.delete(asset.getStorageKey());
            if (mediaStorage.exists(asset.getStorageKey())) {
                throw new IllegalStateException("Physical file deletion failed: storage key still present after delete attempt: "
                        + asset.getStorageKey());
            }
            mediaAssetRepository.delete(asset);

            audit.record()
                    .custom(AuditEventType.MEDIA_ASSET_HARD_DELETED,
                            "MEDIA_ASSET", String.valueOf(id), asset.getOriginalName(),
                            new StringAuditDetails("{\"reason\":\"" + (reason != null ? reason : "") + "\",\"state\":\"PHYSICALLY_DELETED\",\"bulk_count\":" + deleted))
                    .by(currentUser != null ? currentUser.id() : null,
                        currentUser != null ? currentUser.username() : "Системный администратор",
                        currentUser != null ? currentUser.displayName() : "Системный администратор",
                        null)
                    .commit();

            int refsTotalAfter = phase.referencesAfter().totalReferences();
            audit.record()
                    .custom(AuditEventType.MEDIA_ASSET_DELETED,
                            "MEDIA_ASSET", String.valueOf(id), asset.getStorageKey(),
                            new StringAuditDetails("reason=" + reason + (details != null ? ";details=" + details : "")
                                    + ";state=DELETED_PHYSICALLY;references_before=" + refsTotalBefore
                                    + ";references_after=" + refsTotalAfter + ";soft_deleted=" + softDeleted
                                    + ";references_cleaned=" + referencesCleaned + ";file_deleted=true"))
                    .by(currentUser != null ? currentUser.id() : null,
                        currentUser != null ? currentUser.username() : "Системный администратор",
                        currentUser != null ? currentUser.displayName() : "Системный администратор",
                        null)
                    .commit();

            deleted++;
        }
        return Map.of("deletedCount", deleted);
    }

    // ===================== Helpers =====================

    private CleanResult cleanDependenciesWithSafeDocCleanup(Long mediaAssetId, String storageKey, Long userId) {
        int pdfCleaned = 0;
        int audioCleaned = 0;

        List<ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity> pdfDocs = pdfDocumentPort.findByMediaAssetId(mediaAssetId);

        for (ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity doc : pdfDocs) {
            Optional<ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity> locked = Optional.empty();

            try {
                locked = pdfDocumentPort.findByIdWithLock(doc.getId());

                if (locked.isEmpty()) {
                    continue;
                }

                var lockedDoc = locked.get();

                if (!Boolean.TRUE.equals(lockedDoc.getIsDeleted())
                        || !lockedDoc.getMediaAsset().getId().equals(mediaAssetId)) {
                    continue;
                }

                if (!pdfDocumentPort.existsAttemptsByPdfDocumentId(lockedDoc.getId())) {
                    pdfDocumentPort.deleteFieldsByPdfDocumentId(lockedDoc.getId());

                    int deletedDoc = pdfDocumentPort.deleteSoftDeletedDocument(
                            lockedDoc.getId(), mediaAssetId);

                    if (deletedDoc != 1) {
                        throw new StorageConflictException(
                                "Deletion failed: expected 1 PDF document but affected " + deletedDoc,
                                Map.of(
                                        "documentType", "PDF",
                                        "documentId", lockedDoc.getId().toString(),
                                        "mediaAssetId", mediaAssetId,
                                        "expectedRows", 1,
                                        "affectedRows", deletedDoc
                                )
                        );
                    }

                    pdfCleaned++;
                }
            } finally {
                if (locked.isPresent() && entityManager.contains(locked.get())) {
                    entityManager.detach(locked.get());
                }

                if (entityManager.contains(doc)) {
                    entityManager.detach(doc);
                }
            }
        }

        List<ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity> audioDocs = audioDocumentPort.findByMediaAssetId(mediaAssetId);

        for (ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity doc : audioDocs) {
            Optional<ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity> locked = Optional.empty();

            try {
                locked = audioDocumentPort.findByIdWithLock(doc.getId());

                if (locked.isEmpty()) {
                    continue;
                }

                var lockedDoc = locked.get();

                if (!Boolean.TRUE.equals(lockedDoc.getIsDeleted())
                        || !lockedDoc.getMediaAsset().getId().equals(mediaAssetId)) {
                    continue;
                }

                int deletedAudio = audioDocumentPort.deleteSoftDeletedAudioDocument(
                        lockedDoc.getId(), mediaAssetId);

                if (deletedAudio != 1) {
                    throw new StorageConflictException(
                            "Deletion failed: expected 1 Audio document but affected " + deletedAudio,
                            Map.of(
                                    "documentType", "AUDIO",
                                    "documentId", lockedDoc.getId().toString(),
                                    "mediaAssetId", mediaAssetId,
                                    "expectedRows", 1,
                                    "affectedRows", deletedAudio
                            )
                    );
                }

                audioCleaned++;
            } finally {
                if (locked.isPresent() && entityManager.contains(locked.get())) {
                    entityManager.detach(locked.get());
                }

                if (entityManager.contains(doc)) {
                    entityManager.detach(doc);
                }
            }
        }

        CleanResult lessonCleaned = referenceCleaner.cleanDependencies(storageKey, userId);
        return new CleanResult(pdfCleaned + lessonCleaned.pdfCleaned(), audioCleaned + lessonCleaned.audioCleaned(), lessonCleaned.lessonCleaned());
    }

    private ReferenceCounts countTotalReferences(Long id, String storageKey) {
        int pdfRefs = mediaAssetRepository.countPhysicalPdfReferences(id);
        int audioRefs = mediaAssetRepository.countPhysicalAudioReferences(id);
        int jsonbRefs = lessonDocumentRepository.countActiveReferences(mediaAssetReferenceService.fragmentFor(storageKey));
        return new ReferenceCounts(pdfRefs, audioRefs, jsonbRefs);
    }
}
