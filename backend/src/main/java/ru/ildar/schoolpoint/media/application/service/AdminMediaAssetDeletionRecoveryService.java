package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetDeletionJobRepository;

import java.time.Instant;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AdminMediaAssetDeletionRecoveryService {

    private final MediaAssetDeletionJobRepository jobRepository;

    @Transactional
    public MediaAssetDeletionJobEntity retryFailedJob(UUID jobId, String adminUser) {
        MediaAssetDeletionJobEntity job = jobRepository.findById(jobId)
                .orElseThrow(() -> new IllegalArgumentException("Deletion job not found: " + jobId));
        if (job.getStatus() != ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobStatus.FAILED) {
            throw new IllegalStateException("Only FAILED jobs can be retried, current: " + job.getStatus());
        }
        log.info("Admin {} resetting FAILED job {} to PENDING.", adminUser, jobId);
        job.adminResetToPending(adminUser, Instant.now());
        return jobRepository.save(job);
    }

    @Transactional
    public MediaAssetDeletionJobEntity resumeBlockedJob(UUID jobId, String adminUser) {
        MediaAssetDeletionJobEntity job = jobRepository.findById(jobId)
                .orElseThrow(() -> new IllegalArgumentException("Deletion job not found: " + jobId));
        if (job.getStatus() != ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobStatus.BLOCKED) {
            throw new IllegalStateException("Only BLOCKED jobs can be resumed, current: " + job.getStatus());
        }
        log.info("Admin {} resetting BLOCKED job {} to PENDING.", adminUser, jobId);
        job.adminResetToPending(adminUser, Instant.now());
        return jobRepository.save(job);
    }
}
