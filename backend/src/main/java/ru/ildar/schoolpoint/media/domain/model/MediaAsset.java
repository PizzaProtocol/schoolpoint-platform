package ru.ildar.schoolpoint.media.domain.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.education.domain.model.Lesson;

import java.time.Instant;
import java.util.Objects;

/**
 * Медиа-актив урока (RFC: LESSON_DOCUMENT_RFC, R2 — минимальный Assets Module).
 * <p>
 * Физические байты находятся в {@code MediaStorage} (локальный filesystem в V1),
 * здесь — только метаданные и серверный {@code storage_key} (UUID).
 * <p>
 * Инварианты:
 * <ul>
 *   <li>{@code storage_key} — server-generated UUID, уникален;</li>
 *   <li>{@code mime_type} — результат проверки magic bytes (не доверяем браузеру);</li>
 *   <li>права доступа определяются по {@code lesson_id} (не {@code created_by}).</li>
 * </ul>
 */
@Entity
@Table(name = "media_asset")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class MediaAsset extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "lesson_id")
    private Lesson lesson;

    @Enumerated(EnumType.STRING)
    @Column(name = "asset_type", nullable = false, length = 20)
    private AssetType assetType;

    @Column(name = "original_name", nullable = false, length = 255)
    private String originalName;

    /**
     * Optional user-visible title (lesson audio import / lesson pickers).
     * The physical filename remains in {@link #originalName}; blank/null here
     * means consumers fall back to {@code originalName}.
     */
    @Column(name = "display_title", length = 255)
    private String displayTitle;

    /**
     * True when the asset was explicitly attached in the lesson "Аудио урока"
     * section. Media GC treats it as referenced until a detach flow exists.
     */
    @Column(name = "lesson_audio_attached", nullable = false)
    private Boolean lessonAudioAttached = false;

    @Column(name = "storage_key", nullable = false, length = 255)
    private String storageKey;

    @Column(name = "mime_type", nullable = false, length = 127)
    private String mimeType;

    @Column(name = "size_bytes", nullable = false)
    private Long sizeBytes;

    @Column(name = "sha256", nullable = false, length = 64)
    private String sha256;

    /**
     * Origin of a lesson-owned copy created by the audio import flow.
     * {@code sourceAssetId}/{@code sourceStorageKey} point at the original
     * lesson-less (or exercise) asset so repeated imports resolve to this row.
     */
    @Column(name = "source_asset_id")
    private Long sourceAssetId;

    @Column(name = "source_storage_key", length = 255)
    private String sourceStorageKey;

    /**
     * GC grace-period marker (Phase 5.4, V192).
     * <p>
     * {@code null} — asset is not in grace state; non-null — the instant the
     * asset was last observed without references. Deliberately separate from
     * {@code is_deleted}: a marked row stays fully active (readable,
     * streamable, linkable) until final cleanup.
     */
    @Column(name = "orphaned_at")
    private Instant orphanedAt;

    /**
     * Assigns an optional user-visible title. {@code null}/blank clears it so
     * the display falls back to {@link #originalName}.
     */
    public void assignDisplayTitle(String title) {
        if (title == null || title.isBlank()) {
            this.displayTitle = null;
            return;
        }
        String normalized = title.trim();
        this.displayTitle = normalized.length() > 255 ? normalized.substring(0, 255) : normalized;
    }

    public void markLessonAudioAttached() {
        this.lessonAudioAttached = true;
    }

    /** Records the original asset this lesson-owned copy was imported from. */
    public void markSource(Long sourceAssetId, String sourceStorageKey) {
        this.sourceAssetId = sourceAssetId;
        this.sourceStorageKey = sourceStorageKey;
    }

    /** Effective title for pickers/lists: explicit display title, else the original filename. */
    public String getEffectiveTitle() {
        return displayTitle != null && !displayTitle.isBlank() ? displayTitle : originalName;
    }

    public void markOrphaned(Instant now) {
        this.orphanedAt = Objects.requireNonNull(now, "orphanedAt must not be null");
    }

    public void clearOrphaned() {
        this.orphanedAt = null;
    }

    public MediaAsset(Lesson lesson, AssetType assetType, String originalName, String storageKey,
                      String mimeType, Long sizeBytes, String sha256, Long uploadedBy) {
        this.lesson = lesson;
        this.assetType = Objects.requireNonNull(assetType, "assetType must not be null");
        this.originalName = Objects.requireNonNull(originalName, "originalName must not be null");
        this.storageKey = Objects.requireNonNull(storageKey, "storageKey must not be null");
        this.mimeType = Objects.requireNonNull(mimeType, "mimeType must not be null");
        this.sizeBytes = Objects.requireNonNull(sizeBytes, "sizeBytes must not be null");
        this.sha256 = Objects.requireNonNull(sha256, "sha256 must not be null");
        this.createdBy = uploadedBy;
        this.updatedBy = uploadedBy;
    }

    public MediaAsset(AssetType assetType, String originalName, String storageKey,
                      String mimeType, Long sizeBytes, String sha256, Long uploadedBy) {
        this(null, assetType, originalName, storageKey, mimeType, sizeBytes, sha256, uploadedBy);
    }
}