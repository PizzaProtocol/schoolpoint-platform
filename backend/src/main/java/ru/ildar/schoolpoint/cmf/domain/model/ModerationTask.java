package ru.ildar.schoolpoint.cmf.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;
import ru.ildar.schoolpoint.cmf.domain.enums.DecisionType;
import ru.ildar.schoolpoint.cmf.domain.enums.ModerationStatus;
import ru.ildar.schoolpoint.cmf.domain.valueobject.ReviewerInfo;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "moderation_task")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ModerationTask extends ContentBaseEntity {

    @Column(name = "draft_id", nullable = false)
    private Long draftId;

    @Enumerated(EnumType.STRING)
    @Column(name = "content_type", nullable = false, length = 50)
    private ContentType contentType;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 30)
    private ModerationStatus status = ModerationStatus.PENDING;

    @Column(name = "reviewer_id")
    private Long reviewerId;

    @Column(name = "assigned_at")
    private Instant assignedAt;

    @Column(name = "assigned_by_id")
    private Long assignedById;

    @Column(name = "completed_at")
    private Instant completedAt;

    @OneToMany(mappedBy = "moderationTaskId", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("timestamp ASC")
    private List<ModerationDecision> decisions = new ArrayList<>();

    @OneToMany(mappedBy = "moderationTaskId", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("createdAt ASC")
    private List<ModerationComment> comments = new ArrayList<>();

    public ModerationTask(Long draftId, ContentType contentType, Long createdBy) {
        super();
        this.draftId = draftId;
        this.contentType = contentType;
        this.status = ModerationStatus.PENDING;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void assignReviewer(Long reviewerId, Long assignedById) {
        if (this.status != ModerationStatus.PENDING) {
            throw new IllegalStateException("Can only assign reviewer to PENDING task");
        }
        this.reviewerId = reviewerId;
        this.assignedById = assignedById;
        this.assignedAt = Instant.now();
        this.status = ModerationStatus.ASSIGNED;
        this.updatedBy = assignedById;
        this.updatedAt = Instant.now();
    }

    public void startReview(Long userId) {
        if (this.status != ModerationStatus.ASSIGNED) {
            throw new IllegalStateException("Can only start review on ASSIGNED task");
        }
        this.status = ModerationStatus.IN_PROGRESS;
        this.updatedBy = userId;
        this.updatedAt = Instant.now();
    }

    public ModerationDecision submitDecision(Long reviewerId, DecisionType decision, String comment) {
        if (this.status != ModerationStatus.ASSIGNED && this.status != ModerationStatus.IN_PROGRESS) {
            throw new IllegalStateException("Can only submit decision on ASSIGNED or IN_PROGRESS task");
        }
        
        ModerationDecision moderationDecision = new ModerationDecision(
            getId(), reviewerId, decision, comment
        );
        this.decisions.add(moderationDecision);
        
        this.status = ModerationStatus.COMPLETED;
        this.completedAt = Instant.now();
        this.updatedBy = reviewerId;
        this.updatedAt = Instant.now();
        
        return moderationDecision;
    }

    public ModerationComment addComment(Long authorId, String text, Long parentCommentId) {
        if (this.status == ModerationStatus.COMPLETED || this.status == ModerationStatus.CANCELLED) {
            throw new IllegalStateException("Cannot add comment to completed or cancelled task");
        }
        
        ModerationComment comment = new ModerationComment(
            getId(), authorId, text, parentCommentId
        );
        this.comments.add(comment);
        return comment;
    }

    public void cancel(Long userId) {
        if (this.status == ModerationStatus.COMPLETED) {
            throw new IllegalStateException("Cannot cancel completed task");
        }
        this.status = ModerationStatus.CANCELLED;
        this.updatedBy = userId;
        this.updatedAt = Instant.now();
    }

    public boolean isCompleted() {
        return this.status == ModerationStatus.COMPLETED;
    }

    public DecisionType getLastDecision() {
        if (this.decisions.isEmpty()) {
            return null;
        }
        return this.decisions.get(this.decisions.size() - 1).getDecision();
    }
}
