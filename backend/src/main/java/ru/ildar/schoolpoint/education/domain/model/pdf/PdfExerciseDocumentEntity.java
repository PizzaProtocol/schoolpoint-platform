package ru.ildar.schoolpoint.education.domain.model.pdf;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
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
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Authoring-model document for a PDF-based exercise.
 * <p>
 * The binary PDF file is delegated entirely to the {@link MediaAsset} subsystem;
 * this entity stores only the {@code media_asset_id} reference plus exercise
 * association and page count. Filename/mime/size metadata is NOT duplicated here,
 * except for the user-visible {@code title} which is the source of truth for
 * Interactive PDF display name (never renames the physical MediaAsset).
 */
@Entity
@Table(name = "pdf_exercise_documents")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class PdfExerciseDocumentEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "exercise_id", nullable = false)
    private Exercise exercise;

    @ManyToOne(fetch = FetchType.LAZY, optional = true)
    @JoinColumn(name = "question_id")
    private QuestionEntity question;

    @ManyToOne(fetch = FetchType.LAZY, optional = true)
    @JoinColumn(name = "media_asset_id", nullable = true)
    private MediaAsset mediaAsset;

    @Column(name = "binary_available", nullable = false)
    private Boolean binaryAvailable = true;

    @Column(name = "page_count", nullable = false)
    private Integer pageCount;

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

    /**
     * User-visible display title for the Interactive PDF.
     * Source of truth for card rendering; never renames {@link MediaAsset#getOriginalName()}.
     * Never synced automatically with {@code QuestionVersion.title}.
     * Fallback for legacy/NULL is {@code mediaAsset.originalName}.
     */
    @Column(name = "title", nullable = false, length = 255)
    private String title;

    /**
     * Ordered list of original PDF page indices (0-based) that belong to this exercise.
     * {@code null} means "all pages" (backward-compatible default for existing exercises).
     * Example: {@code [0, 2, 3, 4]} means original pages 1, 3, 4, 5 are included.
     */
    @Column(name = "source_page_indices")
    @Convert(converter = IntegerListConverter.class)
    private List<Integer> sourcePageIndices;

    /**
     * Source document type: {@code PDF} (multi-page, PDF coordinates) or
     * {@code IMAGE} (single image, original-pixel coordinates, page_count = 1).
     * Phase 9 M1: the field/annotation tables are reused unchanged for IMAGE.
     */
    @Column(name = "source_type", nullable = false, length = 10)
    private String sourceType = "PDF";

    /** Original image width in pixels. {@code null} for PDF documents. */
    @Column(name = "image_width")
    private Integer imageWidth;

    /** Original image height in pixels. {@code null} for PDF documents. */
    @Column(name = "image_height")
    private Integer imageHeight;

    /**
     * Optional per-source-page PDF geometry (JSON array of
     * {pageIndex,widthPt,heightPt,rotation,cropBoxX,cropBoxY,cropBoxWidth,cropBoxHeight}).
     * {@code null} means legacy fallback (A4 595x842 pt). IMAGE documents always null.
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "page_geometry", columnDefinition = "JSONB")
    private String pageGeometry;

    public PdfExerciseDocumentEntity(Exercise exercise, MediaAsset mediaAsset,
                                     Integer pageCount, Long createdBy) {
        this(exercise, mediaAsset, pageCount, createdBy, mediaAsset.getOriginalName());
    }

    public PdfExerciseDocumentEntity(Exercise exercise, MediaAsset mediaAsset,
                                     Integer pageCount, Long createdBy, String title) {
        this.exercise = Objects.requireNonNull(exercise, "exercise must not be null");
        this.mediaAsset = Objects.requireNonNull(mediaAsset, "mediaAsset must not be null");
        this.pageCount = Objects.requireNonNull(pageCount, "pageCount must not be null");
        this.createdBy = Objects.requireNonNull(createdBy, "createdBy must not be null");
        this.updatedBy = createdBy;
        String raw = title != null ? title : mediaAsset.getOriginalName();
        if (raw == null || raw.isBlank()) {
            raw = "Интерактивный PDF";
        }
        this.title = normalizeTitle(raw);
    }

    /**
     * Returns the effective source page indices. If {@code sourcePageIndices} is null,
     * returns all pages [0..pageCount-1] for backward compatibility.
     */
    public List<Integer> getEffectiveSourcePageIndices() {
        if (sourcePageIndices == null || sourcePageIndices.isEmpty()) {
            return java.util.stream.IntStream.range(0, pageCount).boxed().toList();
        }
        return List.copyOf(sourcePageIndices);
    }

    public void setSourcePageIndices(List<Integer> indices) {
        this.sourcePageIndices = (indices == null || indices.isEmpty()) ? null : new ArrayList<>(indices);
    }

    public void setQuestion(QuestionEntity question) {
        this.question = question;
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

    public void detachFromExercise() {
        this.exercise = null;
    }

    public Long getDeletedBy() {
        return deletedBy;
    }

    public void setDeletedBy(Long deletedBy) {
        this.deletedBy = deletedBy;
    }

    public void updateFile(MediaAsset newAsset, Integer newPageCount, Long userId) {
        this.mediaAsset = Objects.requireNonNull(newAsset, "mediaAsset must not be null");
        this.pageCount = Objects.requireNonNull(newPageCount, "pageCount must not be null");
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    public boolean isImage() {
        return "IMAGE".equals(sourceType);
    }

    /**
     * Configures this document as an IMAGE source after construction.
     * Image documents always represent a single page; field/annotation
     * {@code pageIndex} must be 0 everywhere (enforced in the service).
     */
    public void configureImageSource(int width, int height) {
        if (width <= 0 || height <= 0) {
            throw new IllegalArgumentException("image dimensions must be positive");
        }
        this.sourceType = "IMAGE";
        this.imageWidth = width;
        this.imageHeight = height;
        this.pageCount = 1;
        this.sourcePageIndices = null;
        this.pageGeometry = null;
    }

    public void updatePageGeometry(String pageGeometryJson) {
        this.pageGeometry = (pageGeometryJson == null || pageGeometryJson.isBlank())
                ? null
                : pageGeometryJson;
    }

    /**
     * Replaces the binary of an IMAGE document. Dimensions are re-derived
     * server-side from the new bytes (see service layer).
     */
    public void updateImageFile(MediaAsset newAsset, int width, int height, Long userId) {
        if (!isImage()) {
            throw new IllegalStateException("updateImageFile requires an IMAGE document");
        }
        this.mediaAsset = Objects.requireNonNull(newAsset, "mediaAsset must not be null");
        configureImageSource(width, height);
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
     * Updates the display title. Only metadata is changed.
     * Does not rename MediaAsset, does not touch fields/pages.
     */
    public void detachMediaAsset() {
        this.mediaAsset = null;
        this.binaryAvailable = false;
    }

    public void updateTitle(String newTitle, Long userId) {
        this.title = normalizeTitle(Objects.requireNonNull(newTitle, "title must not be null"));
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    /**
     * Effective title for rendering: stored title if present, otherwise mediaAsset originalName.
     * Used for legacy safety; persisted title is NOT NULL after V183.
     */
    public String getEffectiveTitle() {
        if (title != null && !title.isBlank()) {
            return title;
        }
        if (mediaAsset != null && mediaAsset.getOriginalName() != null) {
            return mediaAsset.getOriginalName();
        }
        return isImage() ? "Интерактивное изображение" : "Интерактивный PDF";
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