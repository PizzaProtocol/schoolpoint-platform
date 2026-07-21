package ru.ildar.schoolpoint.assessment.domain;

import jakarta.persistence.*;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "quiz_question")
@EntityListeners(AuditingEntityListener.class)
public class QuizQuestionEntity {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "quiz_version_id", nullable = false)
    private QuizVersionEntity quizVersion;

    @Column(name = "question_version_id", nullable = false)
    private UUID questionVersionId;

    @Column(name = "order_number", nullable = false)
    private int orderNumber;

    @Column(name = "custom_points")
    private Integer customPoints;

    @Column(name = "xp_reward")
    private Integer xpReward;

    @Column(nullable = false)
    private boolean required;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    protected QuizQuestionEntity() {
        // For JPA
    }

    QuizQuestionEntity(
            QuizVersionEntity quizVersion,
            UUID questionVersionId,
            int orderNumber,
            Integer customPoints,
            Integer xpReward,
            boolean required
    ) {
        Objects.requireNonNull(quizVersion, "quizVersion must not be null");
        Objects.requireNonNull(questionVersionId, "questionVersionId must not be null");
        if (orderNumber <= 0) {
            throw new IllegalArgumentException("orderNumber must be positive");
        }
        if (customPoints != null && customPoints <= 0) {
            throw new IllegalArgumentException("customPoints must be positive if present");
        }
        if (xpReward != null && xpReward <= 0) {
            throw new IllegalArgumentException("xpReward must be positive if present");
        }

        this.id = UUID.randomUUID();
        this.quizVersion = quizVersion;
        this.questionVersionId = questionVersionId;
        this.orderNumber = orderNumber;
        this.customPoints = customPoints;
        this.xpReward = xpReward;
        this.required = required;
    }

    public UUID getId() {
        return id;
    }

    public QuizVersionEntity getQuizVersion() {
        return quizVersion;
    }

    public UUID getQuestionVersionId() {
        return questionVersionId;
    }

    public int getOrderNumber() {
        return orderNumber;
    }

    public Integer getCustomPoints() {
        return customPoints;
    }

    public Integer getXpReward() {
        return xpReward;
    }

    public boolean isRequired() {
        return required;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Long getVersion() {
        return version;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        QuizQuestionEntity that = (QuizQuestionEntity) o;
        return id != null && Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}
