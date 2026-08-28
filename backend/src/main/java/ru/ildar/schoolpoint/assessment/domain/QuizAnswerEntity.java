package ru.ildar.schoolpoint.assessment.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

@Entity
@Table(name = "quiz_answer")
@EntityListeners(AuditingEntityListener.class)
public class QuizAnswerEntity {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "attempt_id", nullable = false)
    private QuizAttemptEntity attempt;

    @Column(name = "question_version_id", nullable = false)
    private UUID questionVersionId;

    @Column(name = "answer_json", nullable = false, columnDefinition = "TEXT")
    private String answerJson;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "snapshot_json", columnDefinition = "JSONB")
    private String snapshotJson;

    @Column(nullable = false)
    private boolean correct;

    @Column(name = "earned_points", nullable = false)
    private int earnedPoints;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    protected QuizAnswerEntity() {
    }

    QuizAnswerEntity(QuizAttemptEntity attempt, UUID questionVersionId,
                     String answerJson, String snapshotJson, boolean correct, int earnedPoints) {
        Objects.requireNonNull(attempt, "attempt must not be null");
        Objects.requireNonNull(questionVersionId, "questionVersionId must not be null");
        Objects.requireNonNull(answerJson, "answerJson must not be null");

        if (answerJson.isBlank()) {
            throw new IllegalArgumentException("answerJson must not be blank");
        }
        if (earnedPoints < 0) {
            throw new IllegalArgumentException(
                    "earnedPoints must be >= 0, but was: " + earnedPoints);
        }

        this.id = UUID.randomUUID();
        this.attempt = attempt;
        this.questionVersionId = questionVersionId;
        this.answerJson = answerJson;
        this.snapshotJson = snapshotJson;
        this.correct = correct;
        this.earnedPoints = earnedPoints;
    }

    public UUID getId() {
        return id;
    }

    public QuizAttemptEntity getAttempt() {
        return attempt;
    }

    public UUID getQuestionVersionId() {
        return questionVersionId;
    }

    public String getAnswerJson() {
        return answerJson;
    }

    public String getSnapshotJson() {
        return snapshotJson;
    }

    public boolean isCorrect() {
        return correct;
    }

    public int getEarnedPoints() {
        return earnedPoints;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof QuizAnswerEntity that)) return false;
        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}
