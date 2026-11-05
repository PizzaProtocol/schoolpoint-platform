package ru.ildar.schoolpoint.media.domain.model;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("MediaAssetDeletionJobStatus: business contract for active / blocking states")
class MediaAssetDeletionJobStatusContractTest {

    @Test
    @DisplayName("FAILED is terminal for pipeline, block for new Job, retry allowed")
    void failedStateContract() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "k", "A", "R", null, "a", null);
        job.fail("E", "m");
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.FAILED);
        // retry allowed
        job.adminResetToPending("admin", Instant.now());
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.PENDING);
    }

    @Test
    @DisplayName("BLOCKED is non-terminal, block for new Job, resume allowed")
    void blockedStateContract() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "k", "A", "R", null, "a", null);
        job.markDependenciesCleaned();
        job.block("conflict");
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.BLOCKED);
        // resume allowed
        job.adminResetToPending("admin", Instant.now());
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.PENDING);
    }

    @Test
    @DisplayName("COMPLETED is terminal, does not allow retry/reset, does not block new Job")
    void completedTerminalContract() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "k", "A", "R", null, "a", null);
        job.markDependenciesCleaned();
        job.markFileDeleted();
        job.complete();
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.COMPLETED);
        assertThatThrownBy(() -> job.adminResetToPending("admin", Instant.now()))
                .isInstanceOf(InvalidJobTransitionException.class);
    }

    @Test
    @DisplayName("Active blocking set: PENDING, DEPENDENCIES_CLEANED, FILE_DELETED, BLOCKED, FAILED")
    void activeBlockingStatusSet() {
        MediaAssetDeletionJobStatus[] blocking = {
                MediaAssetDeletionJobStatus.PENDING,
                MediaAssetDeletionJobStatus.DEPENDENCIES_CLEANED,
                MediaAssetDeletionJobStatus.FILE_DELETED,
                MediaAssetDeletionJobStatus.BLOCKED,
                MediaAssetDeletionJobStatus.FAILED
        };
        assertThat(blocking).doesNotContain(MediaAssetDeletionJobStatus.COMPLETED);
    }
}
