package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobStatus;
import ru.ildar.schoolpoint.media.domain.model.StaleWorkerException;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetDeletionJobRepository;

import java.time.Instant;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class MediaAssetDeletionPipelineRunner {

    private final MediaAssetDependencyCleanupService cleanupService;
    private final MediaAssetPhysicalDeletionService physicalDeletionService;
    private final MediaAssetDeletionFinalizer finalizer;
    private final MediaAssetDeletionJobRepository jobRepository;

    public void runPipeline(UUID jobId, String workerNodeId) {
        UUID pipelineInvocationId = UUID.randomUUID();
        MediaAssetDeletionJobEntity job = jobRepository.findById(jobId)
                .orElseThrow(() -> new IllegalArgumentException("Job not found: " + jobId));
        long startedAt = System.currentTimeMillis();
        MediaAssetDeletionJobStatus statusBefore = job.getStatus();
        String threadName = Thread.currentThread().getName();

        log.info("PIPELINE_STARTED jobId={} pipelineInvocationId={} workerNodeId={} statusBefore={} thread={}",
                jobId, pipelineInvocationId, workerNodeId, statusBefore, threadName);

        try {
            job.verifyLeaseHeld(workerNodeId, Instant.now());
        } catch (StaleWorkerException e) {
            long durationMs = System.currentTimeMillis() - startedAt;
            log.warn("PIPELINE_ABORTED_STALE_WORKER jobId={} pipelineInvocationId={} workerNodeId={} durationMs={} result=STALE_WORKER exceptionClass={} message={}",
                    jobId, pipelineInvocationId, workerNodeId, durationMs, e.getClass().getSimpleName(), e.getMessage());
            return;
        }

        try {
            switch (job.getStatus()) {
                case PENDING -> {
                    long stageStart = System.currentTimeMillis();
                    log.info("DEPENDENCY_CLEANUP_STARTED jobId={} pipelineInvocationId={} stage=PENDING thread={}",
                            jobId, pipelineInvocationId, threadName);
                    cleanupService.cleanDependencies(job.getId(), workerNodeId, pipelineInvocationId);
                    long stageDuration = System.currentTimeMillis() - stageStart;
                    log.info("DEPENDENCY_CLEANUP_COMPLETED jobId={} pipelineInvocationId={} stage=PENDING durationMs={} result=SUCCESS",
                            jobId, pipelineInvocationId, stageDuration);
                    log.info("PIPELINE_COMPLETED jobId={} pipelineInvocationId={} statusBefore={} statusAfter=DEPENDENCIES_CLEANED durationMs={} result=SUCCESS thread={}",
                            jobId, pipelineInvocationId, statusBefore, System.currentTimeMillis() - startedAt, threadName);
                }
                case DEPENDENCIES_CLEANED -> {
                    long stageStart = System.currentTimeMillis();
                    log.info("PHYSICAL_DELETION_STARTED jobId={} pipelineInvocationId={} stage=DEPENDENCIES_CLEANED thread={}",
                            jobId, pipelineInvocationId, threadName);
                    physicalDeletionService.executePhysicalDeletion(job.getId(), workerNodeId);
                    long stageDuration = System.currentTimeMillis() - stageStart;
                    log.info("PHYSICAL_DELETION_COMPLETED jobId={} pipelineInvocationId={} stage=DEPENDENCIES_CLEANED durationMs={} result=SUCCESS",
                            jobId, pipelineInvocationId, stageDuration);
                    log.info("PIPELINE_COMPLETED jobId={} pipelineInvocationId={} statusBefore={} statusAfter=FILE_DELETED durationMs={} result=SUCCESS thread={}",
                            jobId, pipelineInvocationId, statusBefore, System.currentTimeMillis() - startedAt, threadName);
                }
                case FILE_DELETED -> {
                    long stageStart = System.currentTimeMillis();
                    log.info("FINALIZATION_STARTED jobId={} pipelineInvocationId={} stage=FILE_DELETED thread={}",
                            jobId, pipelineInvocationId, threadName);
                    finalizer.finalizeDeletion(job.getId(), workerNodeId);
                    long stageDuration = System.currentTimeMillis() - stageStart;
                    log.info("FINALIZATION_COMPLETED jobId={} pipelineInvocationId={} stage=FILE_DELETED durationMs={} result=SUCCESS",
                            jobId, pipelineInvocationId, stageDuration);
                    log.info("PIPELINE_COMPLETED jobId={} pipelineInvocationId={} statusBefore={} statusAfter=COMPLETED durationMs={} result=SUCCESS thread={}",
                            jobId, pipelineInvocationId, statusBefore, System.currentTimeMillis() - startedAt, threadName);
                }
                case COMPLETED, FAILED, BLOCKED -> {
                    long durationMs = System.currentTimeMillis() - startedAt;
                    log.info("PIPELINE_SKIPPED jobId={} pipelineInvocationId={} statusBefore={} statusAfter={} durationMs={} result=SKIPPED_NON_WORKING thread={}",
                            jobId, pipelineInvocationId, statusBefore, job.getStatus(), durationMs, threadName);
                }
                default -> {
                    long durationMs = System.currentTimeMillis() - startedAt;
                    log.warn("PIPELINE_SKIPPED_UNKNOWN jobId={} pipelineInvocationId={} statusBefore={} durationMs={} result=SKIPPED_UNKNOWN thread={}",
                            jobId, pipelineInvocationId, statusBefore, durationMs, threadName);
                }
            }
        } catch (StaleWorkerException e) {
            long durationMs = System.currentTimeMillis() - startedAt;
            log.warn("PIPELINE_ABORTED_STALE_WORKER jobId={} pipelineInvocationId={} workerNodeId={} durationMs={} result=STALE_WORKER exceptionClass={} message={}",
                    jobId, pipelineInvocationId, workerNodeId, durationMs, e.getClass().getSimpleName(), e.getMessage());
            throw e;
        } catch (ru.ildar.schoolpoint.education.application.service.cleaner.ActiveReferencesRemainingException e) {
            long durationMs = System.currentTimeMillis() - startedAt;
            log.error("PIPELINE_ERROR_ACTIVE_REFERENCES jobId={} pipelineInvocationId={} durationMs={} result=ACTIVE_REFERENCES_REMAINING exceptionClass={} message={}",
                    jobId, pipelineInvocationId, durationMs, e.getClass().getSimpleName(), e.getMessage());
            try {
                job.block(e.getMessage());
                jobRepository.save(job);
            } catch (Exception saveEx) {
                log.error("PIPELINE_ERROR_SAVE_AFTER_BLOCK jobId={} pipelineInvocationId={} exceptionClass={}", jobId, pipelineInvocationId, saveEx.getClass().getSimpleName());
            }
            throw e;
        } catch (Exception e) {
            long durationMs = System.currentTimeMillis() - startedAt;
            log.error("PIPELINE_ERROR jobId={} pipelineInvocationId={} durationMs={} result=FAILURE exceptionClass={} message={}",
                    jobId, pipelineInvocationId, durationMs, e.getClass().getSimpleName(), e.getMessage());
            try {
                String errorCode = e.getClass().getSimpleName();
                String message = (e.getMessage() != null) ? e.getMessage() : errorCode;
                job.fail(errorCode, message);
                jobRepository.save(job);
            } catch (Exception saveEx) {
                log.error("PIPELINE_ERROR_SAVE_AFTER_FAIL jobId={} pipelineInvocationId={} exceptionClass={}", jobId, pipelineInvocationId, saveEx.getClass().getSimpleName());
            }
            throw e;
        }
    }
}
