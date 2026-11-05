package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.media.application.event.MediaAssetDeletedEvent;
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
public class MediaAssetDeletionFinalizer {

    private final MediaAssetDeletionJobRepository jobRepository;
    private final MediaAssetRepository mediaAssetRepository;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional
    public FinalizationResult finalizeDeletion(UUID jobId, String workerNodeId) {
        MediaAssetDeletionJobEntity job = jobRepository.findById(jobId)
                .orElseThrow(() -> new IllegalArgumentException("Deletion job not found: " + jobId));

        if (job.getStatus() != MediaAssetDeletionJobStatus.FILE_DELETED) {
            throw new IllegalStateException("Job must be in FILE_DELETED status, current: " + job.getStatus());
        }

        job.verifyLeaseHeld(workerNodeId, Instant.now());

        MediaAsset asset = mediaAssetRepository.findById(job.getMediaAssetId()).orElse(null);
        if (asset != null) {
            mediaAssetRepository.delete(asset);
            log.info("Deleted MediaAsset record id={} for job={}", asset.getId(), job.getId());
        } else {
            log.info("MediaAsset id={} already absent; idempotent finalization for job={}", job.getMediaAssetId(), job.getId());
        }

        job.markCompleted(workerNodeId, Instant.now());
        jobRepository.save(job);

        Instant completedAt = job.getCompletedAt();
        eventPublisher.publishEvent(new MediaAssetDeletedEvent(
                job.getId(),
                job.getMediaAssetId(),
                job.getStorageKey(),
                job.getAssetType(),
                job.getReason(),
                job.getComment(),
                job.getInitiatedBy(),
                completedAt
        ));

        log.info("Finalization complete for job {}: status={}, completedAt={}", job.getId(), job.getStatus(), completedAt);
        return new FinalizationResult(job.getId(), job.getMediaAssetId(), job.getStorageKey(), completedAt);
    }
}
