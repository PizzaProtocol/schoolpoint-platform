package ru.ildar.schoolpoint.assessment.domain;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

@Entity
@Table(name = "quiz_attempt")
@EntityListeners(AuditingEntityListener.class)
public class QuizAttemptEntity {

    @Id
    private UUID id;

    @Column(name = "student_id", nullable = false)
    private Long studentId;

    @Column(name = "quiz_version_id", nullable = false)
    private UUID quizVersionId;

    @Column(name = "quiz_assignment_id")
    private UUID quizAssignmentId;

    @Enumerated(EnumType.STRING)
    @Column(name = "attempt_mode", nullable = false, length = 10)
    private AttemptMode attemptMode;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private AttemptStatus status;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(nullable = false)
    private int score;

    @Column(name = "max_score", nullable = false)
    private int maxScore;

    @Column(nullable = false)
    private double percentage;

    @Column(nullable = false)
    private boolean passed;

    @OneToMany(mappedBy = "attempt", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("createdAt ASC")
    private List<QuizAnswerEntity> answers = new ArrayList<>();

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    protected QuizAttemptEntity() {
    }

    public QuizAttemptEntity(Long studentId, UUID quizVersionId, UUID quizAssignmentId, AttemptMode attemptMode) {
        Objects.requireNonNull(studentId, "studentId must not be null");
        Objects.requireNonNull(quizVersionId, "quizVersionId must not be null");
        Objects.requireNonNull(attemptMode, "attemptMode must not be null");

        this.id = UUID.randomUUID();
        this.studentId = studentId;
        this.quizVersionId = quizVersionId;
        this.quizAssignmentId = quizAssignmentId;
        this.attemptMode = attemptMode;
        this.status = AttemptStatus.IN_PROGRESS;
        this.startedAt = Instant.now();
        this.score = 0;
        this.maxScore = 0;
        this.percentage = 0.0;
        this.passed = false;
    }

    public QuizAnswerEntity addAnswer(UUID questionVersionId, String answerJson,
                                      boolean correct, int earnedPoints) {
        Objects.requireNonNull(questionVersionId, "questionVersionId must not be null");

        if (status != AttemptStatus.IN_PROGRESS) {
            throw new IllegalStateException(
                    "Cannot add answer: current status is " + status + ", expected IN_PROGRESS");
        }

        boolean alreadyAnswered = answers.stream()
                .anyMatch(a -> a.getQuestionVersionId().equals(questionVersionId));
        if (alreadyAnswered) {
            throw new IllegalArgumentException(
                    "Answer for question version " + questionVersionId + " already exists in this attempt");
        }

        QuizAnswerEntity answer = new QuizAnswerEntity(
                this, questionVersionId, answerJson, null, correct, earnedPoints);
        answers.add(answer);
        return answer;
    }

    public void complete(int maxScore, double passingPercentage) {
        if (status != AttemptStatus.IN_PROGRESS) {
            throw new IllegalStateException(
                    "Cannot complete: current status is " + status + ", expected IN_PROGRESS");
        }
        if (maxScore <= 0) {
            throw new IllegalArgumentException(
                    "maxScore must be greater than 0, but was: " + maxScore);
        }
        if (passingPercentage < 0 || passingPercentage > 100) {
            throw new IllegalArgumentException(
                    "passingPercentage must be between 0 and 100, but was: " + passingPercentage);
        }

        if (answers.isEmpty()) {
            throw new IllegalStateException(
                    "Cannot complete attempt without answers");
        }

        this.score = answers.stream()
                .mapToInt(QuizAnswerEntity::getEarnedPoints)
                .sum();
        this.maxScore = maxScore;
        this.percentage = score * 100.0 / maxScore;
        this.passed = percentage >= passingPercentage;
        this.status = AttemptStatus.COMPLETED;
        this.completedAt = Instant.now();
    }

    public void expire() {
        if (status != AttemptStatus.IN_PROGRESS) {
            throw new IllegalStateException(
                    "Cannot expire: current status is " + status + ", expected IN_PROGRESS");
        }
        this.status = AttemptStatus.EXPIRED;
    }

    public void cancel() {
        if (status != AttemptStatus.IN_PROGRESS) {
            throw new IllegalStateException(
                    "Cannot cancel: current status is " + status + ", expected IN_PROGRESS");
        }
        this.status = AttemptStatus.CANCELLED;
    }

    public UUID getId() {
        return id;
    }

    public Long getStudentId() {
        return studentId;
    }

    public UUID getQuizVersionId() {
        return quizVersionId;
    }

    public UUID getQuizAssignmentId() {
        return quizAssignmentId;
    }

    public AttemptMode getAttemptMode() {
        return attemptMode;
    }

    public AttemptStatus getStatus() {
        return status;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }

    public int getScore() {
        return score;
    }

    public int getMaxScore() {
        return maxScore;
    }

    public double getPercentage() {
        return percentage;
    }

    public boolean isPassed() {
        return passed;
    }

    public List<QuizAnswerEntity> getAnswers() {
        return Collections.unmodifiableList(answers);
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof QuizAttemptEntity that)) return false;
        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}
