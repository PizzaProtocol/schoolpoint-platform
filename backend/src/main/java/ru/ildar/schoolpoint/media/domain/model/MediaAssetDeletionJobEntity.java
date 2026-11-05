package ru.ildar.schoolpoint.media.domain.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "media_asset_deletion_jobs")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class MediaAssetDeletionJobEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false, length = 36)
    private UUID id;

    @Column(name = "media_asset_id", nullable = false)
    private Long mediaAssetId;

    @Column(name = "storage_key", length = 255)
    private String storageKey;

    @Column(name = "asset_type", length = 20)
    private String assetType;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 32, nullable = false)
    private MediaAssetDeletionJobStatus status = MediaAssetDeletionJobStatus.PENDING;

    @Column(name = "reason", nullable = false, length = 64)
    private String reason;

    @Column(name = "comment", columnDefinition = "TEXT")
    private String comment;

    @Column(name = "initiated_by", nullable = false, length = 128)
    private String initiatedBy;

    @Column(name = "correlation_id", length = 255)
    private String correlationId;

    @Column(name = "retry_count", nullable = false)
    private Integer retryCount = 0;

    @Column(name = "max_retries", nullable = false)
    private Integer maxRetries = 3;

    @Column(name = "next_retry_at")
    private Instant nextRetryAt;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "error_details", columnDefinition = "JSONB")
    private String errorDetails;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "worker_node_id", length = 128)
    private String workerNodeId;

    @Column(name = "locked_at")
    private Instant lockedAt;

    @Column(name = "lease_expires_at")
    private Instant leaseExpiresAt;

    @Version
    @Column(name = "version", nullable = false)
    private Long version = 0L;

    public MediaAssetDeletionJobEntity(Long mediaAssetId, String storageKey,
                                       String assetType, String reason, String comment,
                                       String initiatedBy, String correlationId) {
        this.id = UUID.randomUUID();
        this.mediaAssetId = Objects.requireNonNull(mediaAssetId, "mediaAssetId must not be null");
        this.storageKey = storageKey;
        this.assetType = assetType;
        this.status = MediaAssetDeletionJobStatus.PENDING;
        this.reason = Objects.requireNonNull(reason, "reason must not be null");
        this.comment = comment;
        this.initiatedBy = Objects.requireNonNull(initiatedBy, "initiatedBy must not be null");
        this.correlationId = correlationId;
        this.retryCount = 0;
        this.maxRetries = 3;
    }

    public void markDependenciesCleaned(String workerNodeId, Instant now) {
        if (!Objects.equals(this.workerNodeId, workerNodeId)) {
            throw new StaleWorkerException("Lease stolen by another worker: expected=" + workerNodeId + ", actual=" + this.workerNodeId);
        }
        if (this.leaseExpiresAt == null || !this.leaseExpiresAt.isAfter(now)) {
            throw new StaleWorkerException("Lease has expired at: " + this.leaseExpiresAt);
        }
        if (this.status != MediaAssetDeletionJobStatus.PENDING) {
            throw new InvalidJobTransitionException("Invalid transition to DEPENDENCIES_CLEANED from " + this.status);
        }
        this.status = MediaAssetDeletionJobStatus.DEPENDENCIES_CLEANED;
        this.updatedAt = Instant.now();
    }

    public void markDependenciesCleaned() {
        if (this.status != MediaAssetDeletionJobStatus.PENDING) {
            throw new InvalidJobTransitionException("Invalid transition to DEPENDENCIES_CLEANED from " + this.status);
        }
        this.status = MediaAssetDeletionJobStatus.DEPENDENCIES_CLEANED;
        this.updatedAt = Instant.now();
    }

    public void markFileDeleted() {
        if (this.status != MediaAssetDeletionJobStatus.DEPENDENCIES_CLEANED) {
            throw new InvalidJobTransitionException("Invalid transition to FILE_DELETED from " + this.status);
        }
        this.status = MediaAssetDeletionJobStatus.FILE_DELETED;
        this.updatedAt = Instant.now();
    }

    public void markFileDeleted(String workerNodeId, Instant now) {
        if (!Objects.equals(this.workerNodeId, workerNodeId)) {
            throw new StaleWorkerException("Lease stolen by another worker: expected=" + workerNodeId + ", actual=" + this.workerNodeId);
        }
        if (this.leaseExpiresAt == null || !this.leaseExpiresAt.isAfter(now)) {
            throw new StaleWorkerException("Lease has expired at: " + this.leaseExpiresAt);
        }
        if (this.status != MediaAssetDeletionJobStatus.DEPENDENCIES_CLEANED) {
            throw new InvalidJobTransitionException("Invalid transition to FILE_DELETED from " + this.status);
        }
        this.status = MediaAssetDeletionJobStatus.FILE_DELETED;
        this.updatedAt = Instant.now();
    }

    public void markCompleted(String workerNodeId, Instant now) {
        if (!Objects.equals(this.workerNodeId, workerNodeId)) {
            throw new StaleWorkerException("Lease stolen by another worker: expected=" + workerNodeId + ", actual=" + this.workerNodeId);
        }
        if (this.leaseExpiresAt == null || !this.leaseExpiresAt.isAfter(now)) {
            throw new StaleWorkerException("Lease has expired at: " + this.leaseExpiresAt);
        }
        if (this.status != MediaAssetDeletionJobStatus.FILE_DELETED) {
            throw new InvalidJobTransitionException("Invalid transition to COMPLETED from " + this.status);
        }
        this.status = MediaAssetDeletionJobStatus.COMPLETED;
        this.completedAt = now;
        this.updatedAt = now;
        this.clearLease();
    }

    public void complete() {
        if (this.status != MediaAssetDeletionJobStatus.FILE_DELETED) {
            throw new InvalidJobTransitionException("Invalid transition to COMPLETED from " + this.status);
        }
        this.status = MediaAssetDeletionJobStatus.COMPLETED;
        this.completedAt = Instant.now();
        clearLease();
        this.updatedAt = Instant.now();
    }

    public void fail(String errorCode, String errorMessage) {
        if (this.status == MediaAssetDeletionJobStatus.COMPLETED) {
            throw new InvalidJobTransitionException("Operation not allowed on terminal state COMPLETED");
        }
        this.status = MediaAssetDeletionJobStatus.FAILED;
        this.errorMessage = errorCode;
        this.errorDetails = errorMessage;
        this.retryCount = (this.retryCount == null ? 0 : this.retryCount) + 1;
        clearLease();
        scheduleBackoff();
        this.updatedAt = Instant.now();
    }

    public void block(String errorMessage) {
        if (this.status == MediaAssetDeletionJobStatus.COMPLETED) {
            throw new InvalidJobTransitionException("Operation not allowed on terminal state COMPLETED");
        }
        this.status = MediaAssetDeletionJobStatus.BLOCKED;
        this.errorMessage = errorMessage;
        clearLease();
        this.updatedAt = Instant.now();
    }

    public boolean tryAcquireLease(String workerNodeId, java.time.Duration leaseDuration, Instant now) {
        Objects.requireNonNull(workerNodeId, "workerNodeId must not be null");
        Objects.requireNonNull(leaseDuration, "leaseDuration must not be null");
        Objects.requireNonNull(now, "now must not be null");
        if (leaseDuration.isNegative() || leaseDuration.isZero()) {
            throw new IllegalArgumentException("leaseDuration must be positive");
        }
        if (this.status == MediaAssetDeletionJobStatus.COMPLETED) {
            throw new IllegalStateException("Lock allowed only for working states, current: COMPLETED");
        }
        if (this.status != MediaAssetDeletionJobStatus.PENDING
                && this.status != MediaAssetDeletionJobStatus.DEPENDENCIES_CLEANED
                && this.status != MediaAssetDeletionJobStatus.FILE_DELETED) {
            throw new IllegalStateException("Lock allowed only for working states, current: " + this.status);
        }
        if (this.workerNodeId != null && !this.workerNodeId.equals(workerNodeId)) {
            if (this.leaseExpiresAt != null && this.leaseExpiresAt.isAfter(now)) {
                return false;
            }
        }
        this.workerNodeId = workerNodeId;
        this.lockedAt = now;
        this.leaseExpiresAt = now.plus(leaseDuration);
        this.updatedAt = now;
        return true;
    }

    public void verifyLeaseHeld(String workerNodeId, Instant now) {
        if (this.workerNodeId == null || !this.workerNodeId.equals(workerNodeId)) {
            throw new StaleWorkerException("Lease stolen by another worker: expected=" + workerNodeId + ", actual=" + this.workerNodeId);
        }
        if (this.leaseExpiresAt == null || !this.leaseExpiresAt.isAfter(now)) {
            throw new StaleWorkerException("Lease has expired at: " + this.leaseExpiresAt);
        }
    }

    public void clearLease() {
        this.workerNodeId = null;
        this.lockedAt = null;
        this.leaseExpiresAt = null;
        this.updatedAt = Instant.now();
    }

    public void adminResetToPending(String adminUser, Instant now) {
        if (this.status != MediaAssetDeletionJobStatus.FAILED && this.status != MediaAssetDeletionJobStatus.BLOCKED) {
            throw new InvalidJobTransitionException("Admin reset to PENDING is only allowed from FAILED or BLOCKED states, current: " + this.status);
        }
        this.status = MediaAssetDeletionJobStatus.PENDING;
        clearLease();
        this.retryCount = 0;
        this.nextRetryAt = now;
        this.errorMessage = null;
        this.errorDetails = null;
        this.updatedAt = now;
    }

    private void scheduleBackoff() {
        int delayMinutes = Math.min(3 * (retryCount > 0 ? retryCount : 1), 30);
        this.nextRetryAt = Instant.now().plus(delayMinutes, ChronoUnit.MINUTES);
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
        if (this.id == null) this.id = UUID.randomUUID();
        if (this.status == null) this.status = MediaAssetDeletionJobStatus.PENDING;
        if (this.retryCount == null) this.retryCount = 0;
        if (this.maxRetries == null) this.maxRetries = 3;
        if (this.version == null) this.version = 0L;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }
}
