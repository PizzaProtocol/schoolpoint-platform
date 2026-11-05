package ru.ildar.schoolpoint.education.domain.model.audio;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * Authoring-model document for an Exercise-level audio resource (Phase 6.1).
 * <p>
 * Exercise has no Canvas by product decision: audio is a sidecar resource
 * ({@code Exercise 1:N ExerciseAudioDocument}), mirroring the
 * {@code PdfExerciseDocument} pattern without pages/fields. Audio belongs to
 * the Exercise as a whole — there is intentionally NO {@code question_id}.
 * <p>
 * The binary audio file is delegated entirely to the {@link MediaAsset} subsystem;
 * this entity stores only the {@code media_asset_id} reference (AUDIO type,
 * enforced at the service layer) plus the user-visible {@code title} and
 * deterministic {@code sortOrder}. Filename/mime/size metadata is NOT duplicated
 * here. Physical deletion stays owned by the media GC lifecycle: this entity is
 * only soft-deleted, and active rows protect the asset via
 * {@code MediaAssetReferenceService}.
 */
@Entity
@Table(name = "exercise_audio_documents")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ExerciseAudioDocumentEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "exercise_id", nullable = false)
    private Exercise exercise;

    @ManyToOne(fetch = FetchType.LAZY, optional = true)
    @JoinColumn(name = "media_asset_id", nullable = true)
    private MediaAsset mediaAsset;

    @Column(name = "binary_available", nullable = false)
    private Boolean binaryAvailable = true;

    /**
     * User-visible display title for the audio resource.
     * Source of truth for card rendering; never renames {@link MediaAsset#getOriginalName()}.
     * Fallback for legacy/NULL is {@code mediaAsset.originalName}.
     */
    @Column(name = "title", nullable = false, length = 255)
    private String title;

    /**
     * Deterministic position of this audio within the exercise.
     * Ordering key for list responses: {@code sort_order ASC, created_at ASC}.
     */
    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder = 0;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "created_by", nullable = false)
    private Long createdBy;

    @Column(name = "updated_by", nullable = false)
    private Long updatedBy;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @Column(name = "is_deleted", nullable = false)
    private Boolean isDeleted = false;

    @Column(name = "deletion_reason", length = 50)
    private String deletionReason;

    @Column(name = "deletion_explanation", length = 500)
    private String deletionExplanation;

    @Column(name = "deleted_by")
    private Long deletedBy;

    public ExerciseAudioDocumentEntity(Exercise exercise, MediaAsset mediaAsset,
                                       Integer sortOrder, Long createdBy) {
        this(exercise, mediaAsset, sortOrder, createdBy, mediaAsset.getOriginalName());
    }

    public ExerciseAudioDocumentEntity(Exercise exercise, MediaAsset mediaAsset,
                                       Integer sortOrder, Long createdBy, String title) {
        this.exercise = Objects.requireNonNull(exercise, "exercise must not be null");
        this.mediaAsset = Objects.requireNonNull(mediaAsset, "mediaAsset must not be null");
        this.sortOrder = Objects.requireNonNullElse(sortOrder, 0);
        if (this.sortOrder < 0) {
            throw new IllegalArgumentException("sortOrder must not be negative");
        }
        this.createdBy = Objects.requireNonNull(createdBy, "createdBy must not be null");
        this.updatedBy = createdBy;
        String raw = title != null ? title : mediaAsset.getOriginalName();
        if (raw == null || raw.isBlank()) {
            raw = "Аудио";
        }
        this.title = normalizeTitle(raw);
    }

    public void detachMediaAsset() {
        this.mediaAsset = null;
        this.binaryAvailable = false;
    }

    public void updateFile(MediaAsset newAsset, Long userId) {
        this.mediaAsset = Objects.requireNonNull(newAsset, "mediaAsset must not be null");
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    public void updateSortOrder(Integer newSortOrder, Long userId) {
        Objects.requireNonNull(newSortOrder, "sortOrder must not be null");
        if (newSortOrder < 0) {
            throw new IllegalArgumentException("sortOrder must not be negative");
        }
        this.sortOrder = newSortOrder;
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    public void restore(Long userId) {
        java.util.Objects.requireNonNull(userId, "userId must not be null");
        this.isDeleted = false;
        this.deletedAt = null;
        this.updatedBy = userId;
    }

    public void markDeleted(Long userId) {
        java.util.Objects.requireNonNull(userId, "userId must not be null");
        this.deletedAt = Instant.now();
        this.isDeleted = true;
        this.updatedBy = userId;
    }

    /**
     * Marks the audio document as tombstone after admin-forced deletion of its MediaAsset.
     * <p>
     * The binary file is gone, but the document record remains for audit and authoring context.
     * mediaAsset reference is cleared, binaryAvailable becomes false, and deletion metadata is recorded.
     */
    public void markTombstone(Long adminUserId, String reason, String explanation) {
        java.util.Objects.requireNonNull(adminUserId, "adminUserId must not be null");
        this.isDeleted = true;
        this.deletedAt = Instant.now();
        this.deletedBy = adminUserId;
        this.deletionReason = reason;
        this.deletionExplanation = explanation;
        this.mediaAsset = null;
        this.binaryAvailable = false;
        this.updatedBy = adminUserId;
    }

    /**
     * Updates the display title. Only metadata is changed.
     * Does not rename MediaAsset.
     */
    public void detachFromExercise() {
        this.exercise = null;
    }

    public String getDeletionReason() {
        return deletionReason;
    }

    public void setDeletionReason(String deletionReason) {
        this.deletionReason = deletionReason;
    }

    public String getDeletionExplanation() {
        return deletionExplanation;
    }

    public void setDeletionExplanation(String deletionExplanation) {
        this.deletionExplanation = deletionExplanation;
    }

    public Long getDeletedBy() {
        return deletedBy;
    }

    public void setDeletedBy(Long deletedBy) {
        this.deletedBy = deletedBy;
    }

    public void updateTitle(String newTitle, Long userId) {
        this.title = normalizeTitle(Objects.requireNonNull(newTitle, "title must not be null"));
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    /**
     * Effective title for rendering: stored title if present, otherwise mediaAsset originalName.
     * Used for legacy safety; persisted title is NOT NULL after V193.
     */
    public String getEffectiveTitle() {
        if (title != null && !title.isBlank()) {
            return title;
        }
        if (mediaAsset != null && mediaAsset.getOriginalName() != null) {
            return mediaAsset.getOriginalName();
        }
        return "Аудио";
    }

    private static String normalizeTitle(String raw) {
        String trimmed = raw == null ? "" : raw.trim();
        if (trimmed.isEmpty()) {
            throw new IllegalArgumentException("title must not be blank");
        }
        if (trimmed.length() > 255) {
            throw new IllegalArgumentException("title must be at most 255 characters");
        }
        return trimmed;
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }
}
