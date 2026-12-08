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
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

@Entity
@Table(name = "question_option")
@EntityListeners(AuditingEntityListener.class)
public class QuestionOptionEntity {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "task_id", nullable = false)
    private TaskEntity task;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String text;

    @Column(name = "is_correct", nullable = false)
    private boolean isCorrect;

    @Column(name = "order_number", nullable = false)
    private int orderNumber;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    protected QuestionOptionEntity() {
    }

    QuestionOptionEntity(TaskEntity task, String text, boolean isCorrect, int orderNumber) {
        Objects.requireNonNull(task, "task must not be null");
        Objects.requireNonNull(task.getQuestionVersion(), "task.questionVersion must not be null");
        if (text == null || text.isBlank()) {
            throw new IllegalArgumentException("text must not be blank");
        }
        if (orderNumber <= 0) {
            throw new IllegalArgumentException("orderNumber must be greater than 0, but was: " + orderNumber);
        }
        this.id = UUID.randomUUID();
        this.task = task;
        this.text = text;
        this.isCorrect = isCorrect;
        this.orderNumber = orderNumber;
    }

    public UUID getId() {
        return id;
    }

    public TaskEntity getTask() {
        return task;
    }

    public String getText() {
        return text;
    }

    public boolean isCorrect() {
        return isCorrect;
    }

    public int getOrderNumber() {
        return orderNumber;
    }

    void setText(String text) {
        this.text = text;
    }

    void setCorrect(boolean correct) {
        isCorrect = correct;
    }

    void setOrderNumber(int orderNumber) {
        if (task == null) {
            throw new IllegalStateException("Option must belong to a Task");
        }
        task.changeOptionOrderNumber(this, orderNumber);
    }

    /**
     * Package-private ownership-checked order assignment used by {@link TaskEntity}.
     */
    void assignOrderNumberFromTask(TaskEntity task, int newOrderNumber) {
        if (task != this.task) {
            throw new IllegalArgumentException("Option does not belong to this Task");
        }
        if (newOrderNumber <= 0) {
            throw new IllegalArgumentException(
                    "orderNumber must be greater than 0, but was: " + newOrderNumber);
        }
        this.orderNumber = newOrderNumber;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof QuestionOptionEntity that)) return false;
        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}
