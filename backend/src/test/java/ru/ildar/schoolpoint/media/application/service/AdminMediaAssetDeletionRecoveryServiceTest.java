package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobStatus;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetDeletionJobRepository;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@DisplayName("AdminMediaAssetDeletionRecoveryService: retry/reset rules")
class AdminMediaAssetDeletionRecoveryServiceTest {

    @Test
    @DisplayName("Retry FAILED -> PENDING with reset retryCount and nextRetryAt")
    void retryFailed() {
        var repo = mock(MediaAssetDeletionJobRepository.class);
        var service = new AdminMediaAssetDeletionRecoveryService(repo);
        var job = new MediaAssetDeletionJobEntity(1L, "k", null, "R", null, "a", null);
        job.fail("ERR", "msg");
        when(repo.findById(any())).thenReturn(java.util.Optional.of(job));

        service.retryFailedJob(job.getId(), "admin-x");
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.PENDING);
        assertThat(job.getRetryCount()).isEqualTo(0);
        assertThat(job.getNextRetryAt()).isNotNull();
        verify(repo).save(job);
    }

    @Test
    @DisplayName("Resume BLOCKED -> PENDING")
    void resumeBlocked() {
        var repo = mock(MediaAssetDeletionJobRepository.class);
        var service = new AdminMediaAssetDeletionRecoveryService(repo);
        var job = new MediaAssetDeletionJobEntity(2L, "k", null, "R", null, "a", null);
        job.block("blocked");
        when(repo.findById(any())).thenReturn(java.util.Optional.of(job));

        service.resumeBlockedJob(job.getId(), "admin-y");
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.PENDING);
        verify(repo).save(job);
    }

    @Test
    @DisplayName("Retry on COMPLETED is forbidden")
    void retryCompletedForbidden() {
        var repo = mock(MediaAssetDeletionJobRepository.class);
        var service = new AdminMediaAssetDeletionRecoveryService(repo);
        var job = new MediaAssetDeletionJobEntity(3L, "k", null, "R", null, "a", null);
        job.tryAcquireLease("w", java.time.Duration.ofMinutes(2), Instant.now());
        job.markDependenciesCleaned("w", Instant.now());
        job.markFileDeleted("w", Instant.now());
        job.markCompleted("w", Instant.now());
        when(repo.findById(any())).thenReturn(java.util.Optional.of(job));

        assertThatThrownBy(() -> service.retryFailedJob(job.getId(), "admin"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("FAILED");
    }
}
