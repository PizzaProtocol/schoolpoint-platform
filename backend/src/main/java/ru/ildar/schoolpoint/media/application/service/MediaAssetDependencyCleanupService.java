package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.service.cleaner.AudioDependencyCleaner;
import ru.ildar.schoolpoint.education.application.service.cleaner.LessonContentCleaner;
import ru.ildar.schoolpoint.education.application.service.cleaner.PdfDependencyCleaner;
import ru.ildar.schoolpoint.media.domain.model.InvalidJobTransitionException;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobStatus;
import ru.ildar.schoolpoint.media.domain.model.StaleWorkerException;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetDeletionJobRepository;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.time.Instant;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class MediaAssetDependencyCleanupService {

    private final MediaAssetDeletionJobRepository jobRepository;
    private final MediaAssetRepository assetRepository;
    private final PdfDependencyCleaner pdfCleaner;
    private final AudioDependencyCleaner audioCleaner;
    private final LessonContentCleaner lessonCleaner;
    private final MediaAssetReferenceVerifier verifier;

    @Transactional(rollbackFor = Exception.class)
    public CleanupResult cleanDependencies(UUID jobId, String workerNodeId, UUID pipelineInvocationId) {
        MediaAssetDeletionJobEntity job = jobRepository.findById(jobId)
                .orElseThrow(() -> new IllegalArgumentException("Deletion job not found: " + jobId));

        long startedAt = System.currentTimeMillis();
        UUID cleanupInvocationId = UUID.randomUUID();
        MediaAssetDeletionJobStatus beforeStatus = job.getStatus();

        log.info("DEPENDENCY_CLEANUP_STARTED jobId={} cleanupInvocationId={} pipelineInvocationId={} statusBefore={}",
                jobId, cleanupInvocationId, pipelineInvocationId, beforeStatus);

        try {
            // 1. Fencing / lease check
            if (job.getStatus() != ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobStatus.PENDING) {
                throw new IllegalStateException("Job must be in PENDING state for cleanup, current: " + job.getStatus());
            }
            job.verifyLeaseHeld(workerNodeId, Instant.now());

            // 2. Lock target asset
            MediaAsset asset = assetRepository.findByIdWithLock(job.getMediaAssetId())
                    .orElseThrow(() -> new IllegalArgumentException("MediaAsset not found: " + job.getMediaAssetId()));

            // 3. Run cleaners (independent, idempotent)
            int pdfCleaned = pdfCleaner.detachMediaAsset(asset.getId());
            int audioCleaned = audioCleaner.detachMediaAsset(asset.getId());
            int lessonsCleaned = lessonCleaner.cleanDraftReferences(null, asset.getStorageKey(), jobId, pipelineInvocationId, cleanupInvocationId, workerNodeId);

            // 4. Fail-Closed verification
            var verification = verifier.verifyNoActiveReferences(asset.getId(), asset.getStorageKey());
            if (!verification.isClean()) {
                String msg = "Active references remain after cleanup: " + String.join(", ", verification.activeReferencesDescription());
                log.error(msg);
                throw new ru.ildar.schoolpoint.education.application.service.cleaner.ActiveReferencesRemainingException(msg);
            }

            // 5. Advance state machine
            job.markDependenciesCleaned(workerNodeId, Instant.now());
            jobRepository.save(job);

            long durationMs = System.currentTimeMillis() - startedAt;
            log.info("DEPENDENCY_CLEANUP_COMPLETED jobId={} cleanupInvocationId={} pipelineInvocationId={} durationMs={} status=DEPENDENCIES_CLEANED PDF={} Audio={} DraftLessons={}",
                    jobId, cleanupInvocationId, pipelineInvocationId, durationMs, pdfCleaned, audioCleaned, lessonsCleaned);
            return new CleanupResult(pdfCleaned, audioCleaned, lessonsCleaned);
        } catch (Exception e) {
            long durationMs = System.currentTimeMillis() - startedAt;
            MediaAssetDeletionJobStatus actualAfter = job.getStatus();
            log.error("DEPENDENCY_CLEANUP_ERROR jobId={} cleanupInvocationId={} pipelineInvocationId={} durationMs={} statusBefore={} statusAfter={} result=FAILURE exceptionClass={} message={}",
                    jobId, cleanupInvocationId, pipelineInvocationId, durationMs, beforeStatus, actualAfter, e.getClass().getSimpleName(), e.getMessage());
            throw e;
        }
    }
}
