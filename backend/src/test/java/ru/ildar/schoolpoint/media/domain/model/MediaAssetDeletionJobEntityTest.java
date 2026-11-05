package ru.ildar.schoolpoint.media.domain.model;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("MediaAssetDeletionJobEntity: State Machine + Lease Lock + Fencing")
class MediaAssetDeletionJobEntityTest {

    @Test
    @DisplayName("Valid transition PENDING -> DEPENDENCIES_CLEANED")
    void validPendingToDependenciesCleaned() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "key", "PDF", "TEST", null, "admin", "corr");
        job.markDependenciesCleaned();
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.DEPENDENCIES_CLEANED);
    }

    @Test
    @DisplayName("Valid transition DEPENDENCIES_CLEANED -> FILE_DELETED")
    void validDependenciesCleanedToFileDeleted() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "k", "A", "R", null, "a", null);
        job.markDependenciesCleaned();
        job.markFileDeleted();
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.FILE_DELETED);
    }

    @Test
    @DisplayName("Valid transition FILE_DELETED -> COMPLETED")
    void validFileDeletedToCompleted() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "k", "A", "R", null, "a", null);
        job.markDependenciesCleaned();
        job.markFileDeleted();
        job.complete();
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.COMPLETED);
    }

    @Test
    @DisplayName("Invalid transition PENDING -> FILE_DELETED throws InvalidJobTransitionException")
    void invalidPendingToFileDeleted() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "k", "A", "R", null, "a", null);
        assertThatThrownBy(job::markFileDeleted)
                .isInstanceOf(InvalidJobTransitionException.class);
    }

    @Test
    @DisplayName("Transition after COMPLETED is blocked")
    void blockedAfterCompleted() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "k", "A", "R", null, "a", null);
        job.markDependenciesCleaned();
        job.markFileDeleted();
        job.complete();
        assertThatThrownBy(() -> job.markDependenciesCleaned())
                .isInstanceOf(InvalidJobTransitionException.class);
    }

    @Test
    @DisplayName("Fail from PENDING increments retryCount and sets FAILED")
    void failFromPendingIncrementsRetry() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "k", "A", "R", null, "a", null);
        job.fail("ERR", "msg");
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.FAILED);
        assertThat(job.getRetryCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("Admin reset FAILED -> PENDING clears retry and lease")
    void adminResetFailedToPending() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "k", "A", "R", null, "a", null);
        job.fail("E", "m");
        job.adminResetToPending("test", Instant.now());
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.PENDING);
        assertThat(job.getRetryCount()).isEqualTo(0);
    }

    @Test
    @DisplayName("Block from DEPENDENCIES_CLEANED sets BLOCKED and clears lease")
    void blockFromIntermediate() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "k", "A", "R", null, "a", null);
        job.markDependenciesCleaned();
        job.block("conflict");
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.BLOCKED);
    }

    @Test
    @DisplayName("tryAcquireLease sets worker and lease_expires_at")
    void acquireLeaseSetsFields() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "k", "A", "R", null, "a", null);
        Instant now = Instant.parse("2026-01-01T10:00:00Z");
        boolean acquired = job.tryAcquireLease("w-1", Duration.ofMinutes(5), now);
        assertThat(acquired).isTrue();
        assertThat(job.getWorkerNodeId()).isEqualTo("w-1");
        assertThat(job.getLeaseExpiresAt()).isAfter(now);
    }

    @Test
    @DisplayName("verifyLeaseHeld throws StaleWorkerException when worker differs")
    void verifyLeaseHeldThrowsOnStolenLease() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "k", "A", "R", null, "a", null);
        Instant now = Instant.now();
        job.tryAcquireLease("w-1", Duration.ofMinutes(5), now);
        assertThatThrownBy(() -> job.verifyLeaseHeld("w-2", now))
                .isInstanceOf(StaleWorkerException.class)
                .hasMessageContaining("Lease stolen");
    }

    @Test
    @DisplayName("verifyLeaseHeld throws StaleWorkerException when lease expired")
    void verifyLeaseHeldThrowsOnExpiredLease() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "k", "A", "R", null, "a", null);
        Instant past = Instant.parse("2026-01-01T10:00:00Z");
        job.tryAcquireLease("w-1", Duration.ofMinutes(5), past);
        assertThatThrownBy(() -> job.verifyLeaseHeld("w-1", past.plus(Duration.ofMinutes(10))))
                .isInstanceOf(StaleWorkerException.class)
                .hasMessageContaining("expired");
    }

    @Test
    @DisplayName("verifyLeaseHeld succeeds when lease valid and worker matches")
    void verifyLeaseHeldSuccess() {
        MediaAssetDeletionJobEntity job = new MediaAssetDeletionJobEntity(1L, "k", "A", "R", null, "a", null);
        Instant now = Instant.now();
        job.tryAcquireLease("w-1", Duration.ofMinutes(5), now);
        job.verifyLeaseHeld("w-1", now); // no exception
    }
}
