package ru.ildar.schoolpoint.cmf.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.DecisionType;

import java.time.Instant;

@Entity
@Table(name = "moderation_decision")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ModerationDecision {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "moderation_task_id", nullable = false)
    private Long moderationTaskId;

    @Column(name = "reviewer_id", nullable = false)
    private Long reviewerId;

    @Enumerated(EnumType.STRING)
    @Column(name = "decision", nullable = false, length = 30)
    private DecisionType decision;

    @Column(name = "comment")
    private String comment;

    @Column(name = "timestamp", nullable = false)
    private Instant timestamp;

    public ModerationDecision(Long moderationTaskId, Long reviewerId, DecisionType decision, String comment) {
        this.moderationTaskId = moderationTaskId;
        this.reviewerId = reviewerId;
        this.decision = decision;
        this.comment = comment;
        this.timestamp = Instant.now();
    }
}
