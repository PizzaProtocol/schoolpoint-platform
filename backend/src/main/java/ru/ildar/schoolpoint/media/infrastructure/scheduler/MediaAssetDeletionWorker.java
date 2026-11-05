package ru.ildar.schoolpoint.media.infrastructure.scheduler;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.media.application.service.MediaAssetDeletionPipelineRunner;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetDeletionJobRepository;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class MediaAssetDeletionWorker {

    private final MediaAssetDeletionJobRepository jobRepository;
    private final MediaAssetDeletionPipelineRunner pipelineRunner;

    private final String workerNodeId = "node-" + UUID.randomUUID().toString();

    @Scheduled(fixedDelayString = "${media.deletion.worker.poll-interval-ms:5000}")
    public void pollAndProcess() {
        try {
            List<MediaAssetDeletionJobEntity> jobs = jobRepository.findJobsAvailableForProcessing(Instant.now(), 5);
            if (!jobs.isEmpty()) {
                log.info("Worker {} found {} deletion jobs available.", workerNodeId, jobs.size());
            }
            for (MediaAssetDeletionJobEntity job : jobs) {
                try {
                    boolean acquired = job.tryAcquireLease(workerNodeId, Duration.ofMinutes(2), Instant.now());
                    if (!acquired) {
                        log.debug("Worker {} could not acquire lease for job {}; skipping.", workerNodeId, job.getId());
                        continue;
                    }
                    jobRepository.save(job);
                    pipelineRunner.runPipeline(job.getId(), workerNodeId);
                } catch (Exception e) {
                    log.error("Worker {} failed processing job {}: {}", workerNodeId, job.getId(), e.getMessage(), e);
                }
            }
        } catch (Exception e) {
            log.error("Worker {} polling error: {}", workerNodeId, e.getMessage(), e);
        }
    }

    public String getWorkerNodeId() {
        return workerNodeId;
    }
}
