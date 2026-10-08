package ru.ildar.schoolpoint.education.domain.model.pdf;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

/**
 * Попытка решения интерактивного PDF/IMAGE-документа упражнения.
 *
 * <p>{@code answerJson} — сырые ответы ученика, keyed by
 * {@code pdf_exercise_fields.id} as string, например
 * {@code {"<uuid>": "Иван", "<uuid>": true}}. {@code snapshotJson} —
 * снапшот полей с эталонами на момент сдачи, поэтому позднее
 * редактирование полей автором не меняет результат старых попыток.
 *
 * <p>{@code correct} / {@code earnedPoints} — null, когда ни одно поле
 * не имело эталона (все NOT_EVALUATED).
 */
@Entity
@Table(name = "pdf_exercise_attempt")
@EntityListeners(AuditingEntityListener.class)
public class PdfExerciseAttemptEntity {

    @Id
    private UUID id;

    @Column(name = "student_id", nullable = false)
    private Long studentId;

    @Column(name = "pdf_document_id", nullable = false)
    private UUID pdfDocumentId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "answer_json", nullable = false, columnDefinition = "JSONB")
    private String answerJson;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "snapshot_json", nullable = false, columnDefinition = "JSONB")
    private String snapshotJson;

    @Column(nullable = true)
    private Boolean correct;

    @Column(name = "earned_points", nullable = true)
    private Integer earnedPoints;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    protected PdfExerciseAttemptEntity() {
    }

    public PdfExerciseAttemptEntity(Long studentId, UUID pdfDocumentId,
                                    String answerJson, String snapshotJson,
                                    Boolean correct, Integer earnedPoints) {
        Objects.requireNonNull(studentId, "studentId must not be null");
        Objects.requireNonNull(pdfDocumentId, "pdfDocumentId must not be null");
        Objects.requireNonNull(answerJson, "answerJson must not be null");
        Objects.requireNonNull(snapshotJson, "snapshotJson must not be null");

        if (answerJson.isBlank()) {
            throw new IllegalArgumentException("answerJson must not be blank");
        }
        if (snapshotJson.isBlank()) {
            throw new IllegalArgumentException("snapshotJson must not be blank");
        }
        if (earnedPoints != null && earnedPoints < 0) {
            throw new IllegalArgumentException(
                    "earnedPoints must be >= 0, but was: " + earnedPoints);
        }

        this.id = UUID.randomUUID();
        this.studentId = studentId;
        this.pdfDocumentId = pdfDocumentId;
        this.answerJson = answerJson;
        this.snapshotJson = snapshotJson;
        this.correct = correct;
        this.earnedPoints = earnedPoints;
    }

    public UUID getId() {
        return id;
    }

    public Long getStudentId() {
        return studentId;
    }

    public UUID getPdfDocumentId() {
        return pdfDocumentId;
    }

    public String getAnswerJson() {
        return answerJson;
    }

    public String getSnapshotJson() {
        return snapshotJson;
    }

    public Boolean getCorrect() {
        return correct;
    }

    public Integer getEarnedPoints() {
        return earnedPoints;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof PdfExerciseAttemptEntity that)) return false;
        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}
