package ru.ildar.schoolpoint.assessment.domain;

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
 * Попытка ответа ученика на INPUT-вопрос (версию вопроса).
 *
 * <p>{@code answerJson} — ответ ученика (без правильных ответов), например
 * {@code {"input_1": "2"}}. {@code snapshotJson} — полный evaluation contract
 * (весь контент вопроса с правильными ответами и параметрами проверки) на момент ответа.
 * Проверка выполняется по снапшоту, поэтому публикация новой версии не меняет
 * результат старых попыток.
 */
@Entity
@Table(name = "question_attempt")
@EntityListeners(AuditingEntityListener.class)
public class QuestionAttemptEntity {

    @Id
    private UUID id;

    @Column(name = "student_id", nullable = false)
    private Long studentId;

    @Column(name = "question_version_id", nullable = false)
    private UUID questionVersionId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "answer_json", nullable = false, columnDefinition = "JSONB")
    private String answerJson;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "snapshot_json", nullable = false, columnDefinition = "JSONB")
    private String snapshotJson;

    /**
     * Результат проверки: true = все поля верны, false = есть ошибки.
     * null если все пола имеют режим NO_EVALUATION (оценка не проводилась).
     */
    @Column(nullable = true)
    private Boolean correct;

    /**
     * Начисленные баллы.
     * null если все поля имеют режим NO_EVALUATION (оценка не проводилась).
     */
    @Column(name = "earned_points", nullable = true)
    private Integer earnedPoints;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    protected QuestionAttemptEntity() {
    }

    public QuestionAttemptEntity(Long studentId, UUID questionVersionId,
                                 String answerJson, String snapshotJson,
                                 Boolean correct, Integer earnedPoints) {
        Objects.requireNonNull(studentId, "studentId must not be null");
        Objects.requireNonNull(questionVersionId, "questionVersionId must not be null");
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
        this.questionVersionId = questionVersionId;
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

    public UUID getQuestionVersionId() {
        return questionVersionId;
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
        if (!(o instanceof QuestionAttemptEntity that)) return false;
        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}
