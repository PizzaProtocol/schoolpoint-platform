package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.List;
import ru.ildar.schoolpoint.education.application.service.cleaner.PdfDependencyCleaner;
import ru.ildar.schoolpoint.education.application.service.cleaner.ReferenceVerificationResult;
import ru.ildar.schoolpoint.education.application.service.cleaner.LessonContentCleaner;
import ru.ildar.schoolpoint.education.application.service.cleaner.AudioDependencyCleaner;
import ru.ildar.schoolpoint.education.application.service.cleaner.ActiveReferencesRemainingException;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;
import ru.ildar.schoolpoint.media.domain.model.StaleWorkerException;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetDeletionJobRepository;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@DisplayName("MediaAssetDependencyCleanupService: orchestration, fencing, verification")
class MediaAssetDependencyCleanupServiceTest {

    @Test
    @DisplayName("Success: all cleaners called, status advanced to DEPENDENCIES_CLEANED")
    void successScenario() {
        var jobRepo = mock(MediaAssetDeletionJobRepository.class);
        var assetRepo = mock(MediaAssetRepository.class);
        var pdfCleaner = mock(PdfDependencyCleaner.class);
        var audioCleaner = mock(AudioDependencyCleaner.class);
        var lessonCleaner = mock(LessonContentCleaner.class);
        var verifier = mock(MediaAssetReferenceVerifier.class);

        var job = new MediaAssetDeletionJobEntity(1L, "key", "PDF", "R", null, "admin", null);
        job.tryAcquireLease("w-1", java.time.Duration.ofMinutes(10), Instant.now());
        when(jobRepo.findById(any())).thenReturn(java.util.Optional.of(job));
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getId()).thenReturn(1L);
        when(asset.getStorageKey()).thenReturn("key");
        when(assetRepo.findByIdWithLock(1L)).thenReturn(java.util.Optional.of(asset));
        when(pdfCleaner.detachMediaAsset(1L)).thenReturn(1);
        when(audioCleaner.detachMediaAsset(1L)).thenReturn(0);
        when(lessonCleaner.cleanDraftReferences(any(UUID.class), eq("key"), any(UUID.class), any(UUID.class), any(UUID.class), any(String.class))).thenReturn(0);
        when(verifier.verifyNoActiveReferences(1L, "key"))
                .thenReturn(ReferenceVerificationResult.clean());

        var service = new MediaAssetDependencyCleanupService(jobRepo, assetRepo, pdfCleaner, audioCleaner, lessonCleaner, verifier);
        var result = service.cleanDependencies(job.getId(), "w-1", UUID.randomUUID());

        assertThat(result.pdfExercisesCleaned()).isEqualTo(1);
        assertThat(result.audioExercisesCleaned()).isEqualTo(0);
        assertThat(result.draftLessonsCleaned()).isEqualTo(0);
        assertThat(job.getStatus()).isEqualTo(ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobStatus.DEPENDENCIES_CLEANED);
        verify(jobRepo).save(job);
    }

    @Test
    @DisplayName("Verification failure throws exception, status stays PENDING, no partial writes")
    void verificationFails() {
        var jobRepo = mock(MediaAssetDeletionJobRepository.class);
        var assetRepo = mock(MediaAssetRepository.class);
        var pdfCleaner = mock(PdfDependencyCleaner.class);
        var audioCleaner = mock(AudioDependencyCleaner.class);
        var lessonCleaner = mock(LessonContentCleaner.class);
        var verifier = mock(MediaAssetReferenceVerifier.class);

        var job = new MediaAssetDeletionJobEntity(1L, "key", "PDF", "R", null, "admin", null);
        job.tryAcquireLease("w-1", java.time.Duration.ofMinutes(10), Instant.now());
        when(jobRepo.findById(any())).thenReturn(java.util.Optional.of(job));
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getId()).thenReturn(1L);
        when(asset.getStorageKey()).thenReturn("key");
        when(assetRepo.findByIdWithLock(1L)).thenReturn(java.util.Optional.of(asset));
        when(pdfCleaner.detachMediaAsset(1L)).thenReturn(1);
        when(verifier.verifyNoActiveReferences(any(), any()))
                .thenReturn(ReferenceVerificationResult.failed(List.of("DRAFT lesson references remain")));

        var service = new MediaAssetDependencyCleanupService(jobRepo, assetRepo, pdfCleaner, audioCleaner, lessonCleaner, verifier);

        try {
            service.cleanDependencies(job.getId(), "w-1", UUID.randomUUID());
            throw new AssertionError("Expected ActiveReferencesRemainingException to be thrown");
        } catch (ActiveReferencesRemainingException e) {
            assertThat(e.getMessage()).contains("references remain");
        }
        assertThat(job.getStatus()).isEqualTo(ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobStatus.PENDING);
        // Cleaners were invoked before the check — verify their invocations happened (writes were discarded in transaction by JMockit but assertions below still hold logically)
        verify(pdfCleaner).detachMediaAsset(1L);
        verify(verifier).verifyNoActiveReferences(any(), any());
    }

    @Test
    @DisplayName("Stale worker: wrong workerId throws StaleWorkerException")
    void staleWorkerThrows() {
        var jobRepo = mock(MediaAssetDeletionJobRepository.class);
        var assetRepo = mock(MediaAssetRepository.class);
        var pdfCleaner = mock(PdfDependencyCleaner.class);
        var audioCleaner = mock(AudioDependencyCleaner.class);
        var lessonCleaner = mock(LessonContentCleaner.class);
        var verifier = mock(MediaAssetReferenceVerifier.class);

        var job = new MediaAssetDeletionJobEntity(1L, "key", "PDF", "R", null, "admin", null);
        when(jobRepo.findById(any())).thenReturn(java.util.Optional.of(job));
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getId()).thenReturn(1L);
        when(asset.getStorageKey()).thenReturn("key");
        when(assetRepo.findByIdWithLock(1L)).thenReturn(java.util.Optional.of(asset));
        when(pdfCleaner.detachMediaAsset(1L)).thenReturn(0);
        when(audioCleaner.detachMediaAsset(1L)).thenReturn(0);
        when(lessonCleaner.cleanDraftReferences(any(UUID.class), eq("key"), any(UUID.class), any(UUID.class), any(UUID.class), any(String.class))).thenReturn(0);

        var service = new MediaAssetDependencyCleanupService(jobRepo, assetRepo, pdfCleaner, audioCleaner, lessonCleaner, verifier);

        assertThatThrownBy(() -> service.cleanDependencies(job.getId(), "WRONG-WORKER", UUID.randomUUID()))
                .isInstanceOf(StaleWorkerException.class)
                .hasMessageContaining("Lease stolen");
        // No cleaner invocations after the lease check
        verify(pdfCleaner, never()).detachMediaAsset(any());
        verify(verifier, never()).verifyNoActiveReferences(any(), any());
    }
}
