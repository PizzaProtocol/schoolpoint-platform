package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import ru.ildar.schoolpoint.media.application.event.MediaAssetDeletedEvent;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobStatus;
import ru.ildar.schoolpoint.media.domain.model.StaleWorkerException;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetDeletionJobRepository;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@DisplayName("MediaAssetDeletionFinalizer: finalization, idempotency, fencing, audit")
class MediaAssetDeletionFinalizerTest {

    @Test
    @DisplayName("Success: asset deleted, job completed, audit event published")
    void finalizeSuccess() {
        var jobRepo = mock(MediaAssetDeletionJobRepository.class);
        var assetRepo = mock(MediaAssetRepository.class);
        var publisher = mock(org.springframework.context.ApplicationEventPublisher.class);

        var job = new MediaAssetDeletionJobEntity(42L, "s3/key.pdf", "PDF", "reason", "comment", "admin", null);
        job.tryAcquireLease("w-1", java.time.Duration.ofMinutes(10), Instant.now());
        job.markDependenciesCleaned("w-1", Instant.now());
        job.markFileDeleted("w-1", Instant.now());

        when(jobRepo.findById(job.getId())).thenReturn(Optional.of(job));
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getId()).thenReturn(42L);
        when(assetRepo.findById(42L)).thenReturn(Optional.of(asset));

        var service = new MediaAssetDeletionFinalizer(jobRepo, assetRepo, publisher);
        var result = service.finalizeDeletion(job.getId(), "w-1");

        assertThat(result.jobId()).isEqualTo(job.getId());
        assertThat(result.mediaAssetId()).isEqualTo(42L);
        assertThat(result.storageKey()).isEqualTo("s3/key.pdf");
        assertThat(result.completedAt()).isNotNull();
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.COMPLETED);
        assertThat(job.getCompletedAt()).isNotNull();
        verify(assetRepo).delete(asset);
        verify(jobRepo).save(job);

        ArgumentCaptor<MediaAssetDeletedEvent> captor = ArgumentCaptor.forClass(MediaAssetDeletedEvent.class);
        verify(publisher).publishEvent(captor.capture());
        var evt = captor.getValue();
        assertThat(evt.mediaAssetId()).isEqualTo(42L);
        assertThat(evt.storageKey()).isEqualTo("s3/key.pdf");
    }

    @Test
    @DisplayName("Idempotent finalization when asset already missing")
    void idempotentMissingAsset() {
        var jobRepo = mock(MediaAssetDeletionJobRepository.class);
        var assetRepo = mock(MediaAssetRepository.class);
        var publisher = mock(org.springframework.context.ApplicationEventPublisher.class);

        var job = new MediaAssetDeletionJobEntity(99L, "key", null, "R", null, "a", null);
        job.tryAcquireLease("w-2", java.time.Duration.ofMinutes(5), Instant.now());
        job.markDependenciesCleaned("w-2", Instant.now());
        job.markFileDeleted("w-2", Instant.now());

        when(jobRepo.findById(job.getId())).thenReturn(Optional.of(job));
        when(assetRepo.findById(99L)).thenReturn(Optional.empty());

        var service = new MediaAssetDeletionFinalizer(jobRepo, assetRepo, publisher);
        var result = service.finalizeDeletion(job.getId(), "w-2");

        assertThat(result.mediaAssetId()).isEqualTo(99L);
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.COMPLETED);
        verify(assetRepo, never()).delete(any());
        verify(publisher).publishEvent(any(MediaAssetDeletedEvent.class));
    }

    @Test
    @DisplayName("Stale worker throws StaleWorkerException and does not advance")
    void staleWorkerThrows() {
        var jobRepo = mock(MediaAssetDeletionJobRepository.class);
        var assetRepo = mock(MediaAssetRepository.class);
        var publisher = mock(org.springframework.context.ApplicationEventPublisher.class);

        var job = new MediaAssetDeletionJobEntity(7L, null, null, "R", null, "a", null);
        job.tryAcquireLease("w-3", java.time.Duration.ofMinutes(5), Instant.now());
        job.markDependenciesCleaned("w-3", Instant.now());
        job.markFileDeleted("w-3", Instant.now());

        when(jobRepo.findById(job.getId())).thenReturn(Optional.of(job));

        var service = new MediaAssetDeletionFinalizer(jobRepo, assetRepo, publisher);
        assertThatThrownBy(() -> service.finalizeDeletion(job.getId(), "BAD-WORKER"))
                .isInstanceOf(StaleWorkerException.class)
                .hasMessageContaining("Lease stolen");

        verify(jobRepo, never()).save(any());
        verify(publisher, never()).publishEvent(any());
    }

    @Test
    @DisplayName("Tombstone lookup returns info for completed deletion job")
    void tombstoneLookup() {
        var jobRepo = mock(MediaAssetDeletionJobRepository.class);
        var service = new MediaAssetTombstoneService(jobRepo);

        var job = new MediaAssetDeletionJobEntity(55L, "key.pdf", null, "R", null, "admin", null);
        job.tryAcquireLease("w", java.time.Duration.ofMinutes(5), Instant.now());
        job.markDependenciesCleaned("w", Instant.now());
        job.markFileDeleted("w", Instant.now());
        job.markCompleted("w", Instant.now());

        when(jobRepo.findCompletedTombstone("key.pdf")).thenReturn(Optional.of(job));

        assertThat(service.isTombstoned("key.pdf")).isTrue();
        var info = service.getTombstoneInfo("key.pdf");
        assertThat(info).isPresent();
        assertThat(info.get().mediaAssetId()).isEqualTo(55L);
        assertThat(info.get().storageKey()).isEqualTo("key.pdf");
    }
}
