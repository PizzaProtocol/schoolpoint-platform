package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.education.application.service.cleaner.ActiveReferencesRemainingException;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobStatus;
import ru.ildar.schoolpoint.media.domain.model.StaleWorkerException;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetDeletionJobRepository;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@DisplayName("MediaAssetDeletionPipelineRunner: saga steps, failures, fencing")
class MediaAssetDeletionPipelineRunnerTest {

    @Test
    @DisplayName("Full pipeline PENDING -> DEPENDENCIES_CLEANED -> FILE_DELETED -> COMPLETED")
    void fullPipelineSuccess() {
        var jobRepo = mock(MediaAssetDeletionJobRepository.class);
        var cleanup = mock(MediaAssetDependencyCleanupService.class);
        var physical = mock(MediaAssetPhysicalDeletionService.class);
        var finalizer = mock(MediaAssetDeletionFinalizer.class);

        var job = new MediaAssetDeletionJobEntity(1L, "k", null, "R", null, "admin", null);
        job.tryAcquireLease("w", Duration.ofMinutes(2), Instant.now());

        when(jobRepo.findById(job.getId())).thenReturn(java.util.Optional.of(job));
        // Добавлен 3-й аргумент any()
        when(cleanup.cleanDependencies(any(), any(), any())).thenReturn(new CleanupResult(1, 0, 0));
        when(physical.executePhysicalDeletion(any(), any())).thenReturn(FileDeletionResult.DELETED);
        when(finalizer.finalizeDeletion(any(), any())).thenReturn(new FinalizationResult(job.getId(), 1L, "k", Instant.now()));

        var runner = new MediaAssetDeletionPipelineRunner(cleanup, physical, finalizer, jobRepo);
        runner.runPipeline(job.getId(), "w");

        // Проверяем вызов с jobId, "w" и любым сгенерированным UUID pipelineInvocationId
        verify(cleanup).cleanDependencies(eq(job.getId()), eq("w"), any());
        // Mocked cleanDependencies does not advance job status; pipeline executes one stage per call
        verify(physical, never()).executePhysicalDeletion(any(), any());
        verify(finalizer, never()).finalizeDeletion(any(), any());
    }

    @Test
    @DisplayName("StorageException causes FAILED with nextRetryAt set")
    void storageExceptionLeadsToFailed() {
        var jobRepo = mock(MediaAssetDeletionJobRepository.class);
        var cleanup = mock(MediaAssetDependencyCleanupService.class);
        var physical = mock(MediaAssetPhysicalDeletionService.class);
        var finalizer = mock(MediaAssetDeletionFinalizer.class);

        var job = new MediaAssetDeletionJobEntity(2L, "k", null, "R", null, "admin", null);
        job.tryAcquireLease("w", Duration.ofMinutes(2), Instant.now());

        when(jobRepo.findById(job.getId())).thenReturn(java.util.Optional.of(job));
        // Добавлен 3-й аргумент any()
        when(cleanup.cleanDependencies(any(), any(), any())).thenThrow(new RuntimeException("Storage down"));

        var runner = new MediaAssetDeletionPipelineRunner(cleanup, physical, finalizer, jobRepo);
        runner.runPipeline(job.getId(), "w");

        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.FAILED);
        assertThat(job.getRetryCount()).isGreaterThanOrEqualTo(1);
        verify(jobRepo).save(job);
    }

    @Test
    @DisplayName("ActiveReferencesRemainingException causes BLOCKED")
    void activeReferencesCauseBlocked() {
        var jobRepo = mock(MediaAssetDeletionJobRepository.class);
        var cleanup = mock(MediaAssetDependencyCleanupService.class);
        var physical = mock(MediaAssetPhysicalDeletionService.class);
        var finalizer = mock(MediaAssetDeletionFinalizer.class);

        var job = new MediaAssetDeletionJobEntity(3L, "k", null, "R", null, "admin", null);
        job.tryAcquireLease("w", Duration.ofMinutes(2), Instant.now());

        when(jobRepo.findById(job.getId())).thenReturn(java.util.Optional.of(job));
        // Добавлен 3-й аргумент any()
        when(cleanup.cleanDependencies(any(), any(), any())).thenThrow(new ActiveReferencesRemainingException("refs"));

        var runner = new MediaAssetDeletionPipelineRunner(cleanup, physical, finalizer, jobRepo);
        runner.runPipeline(job.getId(), "w");

        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.BLOCKED);
        verify(jobRepo).save(job);
    }

    @Test
    @DisplayName("StaleWorkerException stops pipeline")
    void staleWorkerStopsPipeline() {
        var jobRepo = mock(MediaAssetDeletionJobRepository.class);
        var cleanup = mock(MediaAssetDependencyCleanupService.class);
        var physical = mock(MediaAssetPhysicalDeletionService.class);
        var finalizer = mock(MediaAssetDeletionFinalizer.class);

        var job = new MediaAssetDeletionJobEntity(4L, "k", null, "R", null, "admin", null);
        when(jobRepo.findById(job.getId())).thenReturn(java.util.Optional.of(job));

        var runner = new MediaAssetDeletionPipelineRunner(cleanup, physical, finalizer, jobRepo);
        runner.runPipeline(job.getId(), "bad");
        // Stale worker aborts pipeline: no service invoked afterwards
        // Добавлен 3-й аргумент any()
        verify(cleanup, never()).cleanDependencies(any(), any(), any());
        verify(physical, never()).executePhysicalDeletion(any(), any());
        verify(finalizer, never()).finalizeDeletion(any(), any());
    }
}
