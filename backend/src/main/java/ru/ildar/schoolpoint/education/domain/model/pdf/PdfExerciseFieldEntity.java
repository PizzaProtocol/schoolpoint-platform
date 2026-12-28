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

/**
 * A single answer field rectangle within a {@link PdfExerciseDocumentEntity}.
 * <p>
 * Authoring model only — NO student answer {@code value} column.
 * Coordinates are PDF points (DOUBLE PRECISION in PostgreSQL).
 */
@Entity
@Table(name = "pdf_exercise_fields")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class PdfExerciseFieldEntity {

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

    @Column(name = "x", nullable = false)
    private Double x;

    @Column(name = "y", nullable = false)
    private Double y;

    @Column(name = "width", nullable = false)
    private Double width;

    @Column(name = "height", nullable = false)
    private Double height;

    @Column(name = "field_type", nullable = false, length = 50)
    private String fieldType;

    @Column(name = "name", length = 255)
    private String name;

    @Column(name = "required", nullable = false)
    private Boolean required = false;

    @Column(name = "read_only", nullable = false)
    private Boolean readOnly = false;

    @Column(name = "value", length = 4000)
    private String value;

    @Column(name = "font_size")
    private Integer fontSize;

    @Column(name = "text_color", length = 7)
    private String textColor;

    @Column(name = "correct_answers", columnDefinition = "TEXT")
    private String correctAnswers;

    @Column(name = "case_sensitive", nullable = false)
    private Boolean caseSensitive = false;

    @Column(name = "exact_match", nullable = false)
    private Boolean exactMatch = false;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public PdfExerciseFieldEntity(PdfExerciseDocumentEntity pdfDocument, int pageIndex, int sortOrder,
                                   double x, double y, double width, double height,
                                   String fieldType, String name, boolean required, boolean readOnly, String value, Integer fontSize, String textColor) {
        this(pdfDocument, pageIndex, sortOrder, x, y, width, height, fieldType, name, required, readOnly, value, fontSize, textColor, null, false, false);
    }

    public PdfExerciseFieldEntity(PdfExerciseDocumentEntity pdfDocument, int pageIndex, int sortOrder,
                                   double x, double y, double width, double height,
                                   String fieldType, String name, boolean required, boolean readOnly,
                                   String value, Integer fontSize, String textColor,
                                   String correctAnswers, Boolean caseSensitive, Boolean exactMatch) {
        this.pdfDocument = Objects.requireNonNull(pdfDocument, "pdfDocument must not be null");
        this.pageIndex = Objects.requireNonNull(pageIndex, "pageIndex must not be null");
        this.sortOrder = Objects.requireNonNull(sortOrder, "sortOrder must not be null");
        this.x = Objects.requireNonNull(x, "x must not be null");
        this.y = Objects.requireNonNull(y, "y must not be null");
        this.width = Objects.requireNonNull(width, "width must not be null");
        this.height = Objects.requireNonNull(height, "height must not be null");
        this.fieldType = Objects.requireNonNull(fieldType, "fieldType must not be null");
        this.name = name;
        this.required = required;
        this.readOnly = readOnly;
        this.value = value;
        this.fontSize = fontSize;
        this.textColor = textColor;
        this.correctAnswers = correctAnswers;
        this.caseSensitive = caseSensitive != null ? caseSensitive : false;
        this.exactMatch = exactMatch != null ? exactMatch : false;
    }

    public PdfExerciseFieldEntity(PdfExerciseDocumentEntity pdfDocument, int pageIndex, int sortOrder,
                                   double x, double y, double width, double height,
                                   String fieldType, String name, boolean required, boolean readOnly, String value) {
        this(pdfDocument, pageIndex, sortOrder, x, y, width, height, fieldType, name, required, readOnly, value, null, null);
    }

    public PdfExerciseFieldEntity(PdfExerciseDocumentEntity pdfDocument, int pageIndex, int sortOrder,
                                   double x, double y, double width, double height,
                                   String fieldType, String name, boolean required, boolean readOnly) {
        this(pdfDocument, pageIndex, sortOrder, x, y, width, height, fieldType, name, required, readOnly, null, null, null);
    }

    /**
     * Applies field attributes to this entity in place, preserving {@code id} and {@code pdfDocument}.
     * Used by diff-based upsert so existing records keep their server-generated UUID.
     */
    public void applyFrom(Integer pageIndex, Integer sortOrder,
                          Double x, Double y, Double width, Double height,
                          String fieldType, String name, Boolean required, Boolean readOnly,
                          String value, Integer fontSize, String textColor,
                          String correctAnswers, Boolean caseSensitive, Boolean exactMatch) {
        this.pageIndex = Objects.requireNonNull(pageIndex, "pageIndex must not be null");
        this.sortOrder = Objects.requireNonNull(sortOrder, "sortOrder must not be null");
        this.x = Objects.requireNonNull(x, "x must not be null");
        this.y = Objects.requireNonNull(y, "y must not be null");
        this.width = Objects.requireNonNull(width, "width must not be null");
        this.height = Objects.requireNonNull(height, "height must not be null");
        this.fieldType = Objects.requireNonNull(fieldType, "fieldType must not be null");
        this.name = name;
        this.required = required;
        this.readOnly = readOnly;
        this.value = value;
        this.fontSize = fontSize;
        this.textColor = textColor;
        this.correctAnswers = correctAnswers;
        this.caseSensitive = caseSensitive != null ? caseSensitive : false;
        this.exactMatch = exactMatch != null ? exactMatch : false;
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