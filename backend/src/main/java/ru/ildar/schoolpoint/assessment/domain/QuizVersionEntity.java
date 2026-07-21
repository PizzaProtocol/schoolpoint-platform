package ru.ildar.schoolpoint.assessment.domain;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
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
import ru.ildar.schoolpoint.common.exception.BusinessException;

@Entity
@Table(name = "quiz_version")
@EntityListeners(AuditingEntityListener.class)
public class QuizVersionEntity {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "quiz_id", nullable = false)
    private QuizEntity quiz;

    @Column(name = "version_number", nullable = false)
    private int versionNumber;

    @Column(nullable = false)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "quiz_type", nullable = false, length = 20)
    private QuizType quizType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private QuizStatus status;

    @Column(name = "time_limit_minutes")
    private Integer timeLimitMinutes;

    @Column(name = "attempt_limit")
    private Integer attemptLimit;

    @Column(name = "random_order", nullable = false)
    private boolean randomOrder;

    @Column(name = "shuffle_answers", nullable = false)
    private boolean shuffleAnswers;

    @Column(name = "passing_score_percent")
    private Integer passingScorePercent;

    @OneToMany(mappedBy = "quizVersion", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("orderNumber ASC")
    private List<QuizQuestionEntity> questions = new ArrayList<>();

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    protected QuizVersionEntity() {
    }

    QuizVersionEntity(QuizEntity quiz, int versionNumber, String title, String description,
                      QuizType quizType, QuizStatus status, Integer timeLimitMinutes,
                      Integer attemptLimit, boolean randomOrder, boolean shuffleAnswers,
                      Integer passingScorePercent) {
        Objects.requireNonNull(quiz, "quiz must not be null");
        Objects.requireNonNull(quizType, "quizType must not be null");
        Objects.requireNonNull(status, "status must not be null");

        if (versionNumber <= 0) {
            throw new BusinessException(
                    "versionNumber must be greater than 0, but was: " + versionNumber);
        }
        if (title == null || title.isBlank()) {
            throw new BusinessException("title must not be blank");
        }
        if (timeLimitMinutes != null && timeLimitMinutes <= 0) {
            throw new BusinessException(
                    "timeLimitMinutes must be greater than 0 when specified, but was: " + timeLimitMinutes);
        }
        if (attemptLimit != null && attemptLimit <= 0) {
            throw new BusinessException(
                    "attemptLimit must be greater than 0 when specified, but was: " + attemptLimit);
        }
        if (passingScorePercent != null && (passingScorePercent < 0 || passingScorePercent > 100)) {
            throw new BusinessException(
                    "passingScorePercent must be between 0 and 100 when specified, but was: " + passingScorePercent);
        }

        this.id = UUID.randomUUID();
        this.quiz = quiz;
        this.versionNumber = versionNumber;
        this.title = title;
        this.description = description;
        this.quizType = quizType;
        this.status = status;
        this.timeLimitMinutes = timeLimitMinutes;
        this.attemptLimit = attemptLimit;
        this.randomOrder = randomOrder;
        this.shuffleAnswers = shuffleAnswers;
        this.passingScorePercent = passingScorePercent;
    }

    public void submitForReview() {
        if (status != QuizStatus.DRAFT) {
            throw new BusinessException(
                    "Cannot submit for review: current status is " + status + ", expected DRAFT");
        }
        this.status = QuizStatus.IN_REVIEW;
    }

    public void publish() {
        if (status != QuizStatus.IN_REVIEW) {
            throw new BusinessException(
                    "Cannot publish: current status is " + status + ", expected IN_REVIEW");
        }
        validateReadyForPublish();
        this.status = QuizStatus.PUBLISHED;
    }

    private void validateReadyForPublish() {
        if (questions.isEmpty()) {
            throw new BusinessException(
                    "Cannot publish quiz version without questions");
        }

        long uniqueQuestions = questions.stream()
                .map(QuizQuestionEntity::getQuestionVersionId)
                .distinct()
                .count();

        if (uniqueQuestions != questions.size()) {
            throw new BusinessException(
                    "Quiz contains duplicate question versions");
        }

        boolean allHavePositivePoints = questions.stream()
                .allMatch(q -> q.getCustomPoints() == null || q.getCustomPoints() > 0);

        if (!allHavePositivePoints) {
            throw new BusinessException(
                    "All questions must have positive points or null (use question default)");
        }

        if (passingScorePercent != null && (passingScorePercent < 0 || passingScorePercent > 100)) {
            throw new BusinessException(
                    "passingScorePercent must be between 0 and 100, but was: " + passingScorePercent);
        }
    }

    public void archive() {
        if (status != QuizStatus.PUBLISHED) {
            throw new BusinessException(
                    "Cannot archive: current status is " + status + ", expected PUBLISHED");
        }
        this.status = QuizStatus.ARCHIVED;
    }

    public QuizQuestionEntity addQuestion(UUID questionVersionId, int orderNumber,
                                           Integer customPoints, Integer xpReward, boolean required) {
        Objects.requireNonNull(questionVersionId, "questionVersionId must not be null");

        if (status != QuizStatus.DRAFT) {
            throw new BusinessException(
                    "Cannot add question: current status is " + status + ", expected DRAFT");
        }

        boolean orderExists = questions.stream()
                .anyMatch(q -> q.getOrderNumber() == orderNumber);
        if (orderExists) {
            throw new BusinessException(
                    "Question with orderNumber " + orderNumber + " already exists in this version");
        }

        boolean questionVersionExists = questions.stream()
                .anyMatch(q -> q.getQuestionVersionId().equals(questionVersionId));
        if (questionVersionExists) {
            throw new BusinessException(
                    "Question version " + questionVersionId + " already exists in this version");
        }

        QuizQuestionEntity quizQuestion = new QuizQuestionEntity(
                this, questionVersionId, orderNumber, customPoints, xpReward, required);
        questions.add(quizQuestion);
        return quizQuestion;
    }

    public void removeQuestion(UUID questionVersionId) {
        Objects.requireNonNull(questionVersionId, "questionVersionId must not be null");

        if (status != QuizStatus.DRAFT) {
            throw new BusinessException(
                    "Cannot remove question: current status is " + status + ", expected DRAFT");
        }

        boolean removed = questions.removeIf(
                q -> q.getQuestionVersionId().equals(questionVersionId));

        if (!removed) {
            throw new BusinessException(
                    "Question version " + questionVersionId + " not found in this quiz version");
        }
    }

    public UUID getId() {
        return id;
    }

    public QuizEntity getQuiz() {
        return quiz;
    }

    public int getVersionNumber() {
        return versionNumber;
    }

    public String getTitle() {
        return title;
    }

    public String getDescription() {
        return description;
    }

    public QuizType getQuizType() {
        return quizType;
    }

    public QuizStatus getStatus() {
        return status;
    }

    public Integer getTimeLimitMinutes() {
        return timeLimitMinutes;
    }

    public Integer getAttemptLimit() {
        return attemptLimit;
    }

    public Integer getPassingScorePercent() {
        return passingScorePercent;
    }

    public boolean isRandomOrder() {
        return randomOrder;
    }

    public boolean isShuffleAnswers() {
        return shuffleAnswers;
    }

    public List<QuizQuestionEntity> getQuestions() {
        return Collections.unmodifiableList(questions);
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof QuizVersionEntity that)) return false;
        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}
