package ru.ildar.schoolpoint.education.domain.model.pdf;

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
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "pdf_exercise_annotations")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class PdfExerciseAnnotationEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "pdf_document_id", nullable = false)
    private PdfExerciseDocumentEntity pdfDocument;

    @Column(name = "page_index", nullable = false)
    private Integer pageIndex;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Column(name = "type", nullable = false, length = 20)
    private String type;

    @Column(name = "color", nullable = false, length = 20)
    private String color;

    @Column(name = "opacity", nullable = false)
    private Double opacity;

    @Column(name = "width")
    private Double width;

    @Column(name = "points", columnDefinition = "TEXT")
    private String points;

    @Column(name = "rects", columnDefinition = "TEXT")
    private String rects;

    @Column(name = "text_content", columnDefinition = "TEXT")
    private String textContent;

    @Column(name = "font_size")
    private Double fontSize;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public PdfExerciseAnnotationEntity(PdfExerciseDocumentEntity pdfDocument, int pageIndex, int sortOrder,
                                       String type, String color, double opacity, Double width,
                                       String points, String rects) {
        this(pdfDocument, pageIndex, sortOrder, type, color, opacity, width, points, rects, null, null);
    }

    public PdfExerciseAnnotationEntity(PdfExerciseDocumentEntity pdfDocument, int pageIndex, int sortOrder,
                                       String type, String color, double opacity, Double width,
                                       String points, String rects, String textContent, Double fontSize) {
        this.pdfDocument = Objects.requireNonNull(pdfDocument, "pdfDocument must not be null");
        this.pageIndex = pageIndex;
        this.sortOrder = sortOrder;
        this.type = Objects.requireNonNull(type, "type must not be null");
        this.color = Objects.requireNonNull(color, "color must not be null");
        this.opacity = opacity;
        this.width = width;
        this.points = points;
        this.rects = rects;
        this.textContent = textContent;
        this.fontSize = fontSize;
    }

    /**
     * Applies annotation attributes to this entity in place, preserving {@code id} and {@code pdfDocument}.
     * Used by diff-based upsert so existing records keep their server-generated UUID.
     */
    public void applyFrom(Integer pageIndex, Integer sortOrder,
                          String type, String color, Double opacity, Double width,
                          String points, String rects, String textContent, Double fontSize) {
        this.pageIndex = pageIndex;
        this.sortOrder = sortOrder;
        this.type = Objects.requireNonNull(type, "type must not be null");
        this.color = Objects.requireNonNull(color, "color must not be null");
        this.opacity = opacity;
        this.width = width;
        this.points = points;
        this.rects = rects;
        this.textContent = textContent;
        this.fontSize = fontSize;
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
