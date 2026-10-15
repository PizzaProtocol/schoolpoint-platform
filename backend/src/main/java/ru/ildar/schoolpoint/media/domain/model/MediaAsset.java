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

    @Column(name = "storage_key", nullable = false, length = 255)
    private String storageKey;

    @Column(name = "mime_type", nullable = false, length = 127)
    private String mimeType;

    @Column(name = "size_bytes", nullable = false)
    private Long sizeBytes;

    @Column(name = "sha256", nullable = false, length = 64)
    private String sha256;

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