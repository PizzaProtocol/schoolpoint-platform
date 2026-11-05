package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.StringAuditDetails;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobStatus;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetDeletionJobRepository;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AdminMediaAssetDeletionService {

    private final MediaAssetRepository mediaAssetRepository;
    private final MediaAssetDeletionJobRepository jobRepository;
    private final Audit audit;

    @Transactional
    public MediaAssetDeletionJobEntity requestDeletion(Long mediaAssetId, String reason, String explanation,
                                                       Long adminUserId, String correlationId) {
        if (mediaAssetId == null) {
            throw new IllegalArgumentException("mediaAssetId must not be null");
        }
        if (reason == null || reason.isBlank()) {
            throw new IllegalArgumentException("reason must not be blank");
        }

        MediaAsset asset = mediaAssetRepository.findByIdWithLock(mediaAssetId)
                .orElseThrow(() -> new ru.ildar.schoolpoint.common.exception.NotFoundException("MediaAsset not found: " + mediaAssetId));

        List<MediaAssetDeletionJobEntity> activeJobs = jobRepository
                .findActiveByMediaAssetId(mediaAssetId);
        if (activeJobs != null && !activeJobs.isEmpty()) {
            throw new ru.ildar.schoolpoint.media.domain.model.DeletionJobAlreadyActiveException(
                    "Active deletion job already exists for media asset " + mediaAssetId + ": job=" + activeJobs.get(0).getId());
        }

        String storageKey = asset.getStorageKey();
        String assetType = asset.getAssetType() != null ? asset.getAssetType().name() : null;

        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(
                mediaAssetId,
                storageKey,
                assetType,
                reason,
                explanation,
                adminUserId != null ? String.valueOf(adminUserId) : "system",
                correlationId
        );
        job = jobRepository.save(job);

        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_HARD_DELETE_REQUESTED,
                        "MEDIA_ASSET", String.valueOf(mediaAssetId),
                        asset.getOriginalName(),
                        new StringAuditDetails("correlationId=" + correlationId
                                + ";reason=" + reason
                                + ";explanation=" + (explanation != null ? explanation : "")
                                + ";jobId=" + job.getId()))
                .by(adminUserId != null ? adminUserId : 0L,
                        adminUserId != null ? "admin" : "system",
                        adminUserId != null ? "admin" : "system",
                        null)
                .commit();

        return job;
    }

    @Transactional(readOnly = true)
    public MediaAssetDeletionJobEntity getDeletionStatus(UUID jobId) {
        return jobRepository.findById(jobId)
                .orElseThrow(() -> new IllegalArgumentException("Job not found: " + jobId));
    }

    @Transactional
    public MediaAssetDeletionJobEntity retryDeletion(UUID jobId, Long adminUserId) {
        MediaAssetDeletionJobEntity initialJob = jobRepository.findById(jobId)
                .orElseThrow(() -> new IllegalArgumentException("Job not found: " + jobId));

        Long mediaAssetId = initialJob.getMediaAssetId();

        mediaAssetRepository.findByIdWithLock(mediaAssetId)
                .orElseThrow(() -> new IllegalArgumentException("Linked MediaAsset not found: " + mediaAssetId));

        MediaAssetDeletionJobEntity job = jobRepository.findByIdWithLock(jobId)
                .orElseThrow(() -> new IllegalArgumentException("Job not found: " + jobId));

        MediaAssetDeletionJobStatus current = job.getStatus();
        if (current != MediaAssetDeletionJobStatus.FAILED) {
            throw new IllegalStateException("Retry is only allowed for FAILED state, current: " + current);
        }

        job.adminResetToPending(String.valueOf(adminUserId != null ? adminUserId : 0L), Instant.now());
        job = jobRepository.save(job);

        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_HARD_DELETE_REQUESTED,
                        "MEDIA_ASSET", String.valueOf(mediaAssetId),
                        null,
                        new StringAuditDetails("action=RETRY_FAILED;reason=admin_retry;jobId=" + jobId))
                .by(adminUserId != null ? adminUserId : 0L,
                        adminUserId != null ? "admin" : "system",
                        adminUserId != null ? "admin" : "system",
                        null)
                .commit();

        return job;
    }

    @Transactional
    public MediaAssetDeletionJobEntity resumeBlockedDeletion(UUID jobId, Long adminUserId) {
        MediaAssetDeletionJobEntity initialJob = jobRepository.findById(jobId)
                .orElseThrow(() -> new IllegalArgumentException("Job not found: " + jobId));

        Long mediaAssetId = initialJob.getMediaAssetId();

        mediaAssetRepository.findByIdWithLock(mediaAssetId)
                .orElseThrow(() -> new IllegalArgumentException("Linked MediaAsset not found: " + mediaAssetId));

        MediaAssetDeletionJobEntity job = jobRepository.findByIdWithLock(jobId)
                .orElseThrow(() -> new IllegalArgumentException("Job not found: " + jobId));

        if (job.getStatus() != MediaAssetDeletionJobStatus.BLOCKED) {
            throw new IllegalStateException("Resume is only allowed for BLOCKED state, current: " + job.getStatus());
        }

        job.adminResetToPending(String.valueOf(adminUserId != null ? adminUserId : 0L), Instant.now());
        job = jobRepository.save(job);

        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_HARD_DELETE_REQUESTED,
                        "MEDIA_ASSET", String.valueOf(mediaAssetId),
                        null,
                        new StringAuditDetails("action=RESUME_BLOCKED;reason=admin_resume;jobId=" + jobId))
                .by(adminUserId != null ? adminUserId : 0L,
                        adminUserId != null ? "admin" : "system",
                        adminUserId != null ? "admin" : "system",
                        null)
                .commit();

        return job;
    }
}
