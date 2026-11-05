package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobStatus;
import ru.ildar.schoolpoint.media.domain.model.StaleWorkerException;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetDeletionJobRepository;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.time.Instant;
import java.util.UUID;

import org.springframework.transaction.support.TransactionTemplate;

@Slf4j
@Service
@RequiredArgsConstructor
public class MediaAssetPhysicalDeletionService {

    private final MediaAssetDeletionJobRepository jobRepository;
    private final MediaAssetRepository mediaAssetRepository;
    private final MediaStorage mediaStorage;
    private final TransactionTemplate transactionTemplate;

    @Transactional
    public FileDeletionResult executePhysicalDeletion(UUID jobId, String workerNodeId) {
        MediaAssetDeletionJobEntity job = jobRepository.findById(jobId)
                .orElseThrow(() -> new IllegalArgumentException("Deletion job not found: " + jobId));

        if (job.getStatus() != MediaAssetDeletionJobStatus.DEPENDENCIES_CLEANED) {
            throw new IllegalStateException("Job must be in DEPENDENCIES_CLEANED status, current: " + job.getStatus());
        }

        job.verifyLeaseHeld(workerNodeId, Instant.now());

        MediaAsset asset = mediaAssetRepository.findByIdWithLock(job.getMediaAssetId())
                .orElseThrow(() -> new IllegalArgumentException("MediaAsset not found: " + job.getMediaAssetId()));

        String storageKey = job.getStorageKey();
        if (storageKey == null || storageKey.isBlank()) {
            storageKey = asset.getStorageKey();
        }

        FileDeletionResult result;
        try {
            result = mediaStorage.deleteWithVerification(storageKey);
        } catch (Exception e) {
            log.error("Physical file deletion failed for job {} storageKey={}", job.getId(), storageKey, e);
            throw e;
        }

        job.markFileDeleted(workerNodeId, Instant.now());
        transactionTemplate.execute(status -> {
            jobRepository.save(job);
            return null;
        });

        log.info("Physical deletion complete for job {} (asset {}): result={}", job.getId(), asset.getId(), result);
        return result;
    }
}
