package ru.ildar.schoolpoint.cmf.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.WorkflowStatus;

import java.time.Instant;

@Entity
@Table(name = "workflow_transition")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class WorkflowTransition {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "draft_id", nullable = false)
    private Long draftId;

    @Enumerated(EnumType.STRING)
    @Column(name = "from_status", nullable = false, length = 30)
    private WorkflowStatus fromStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "to_status", nullable = false, length = 30)
    private WorkflowStatus toStatus;

    @Column(name = "action", nullable = false, length = 50)
    private String action;

    @Column(name = "actor_id", nullable = false)
    private Long actorId;

    @Column(name = "comment")
    private String comment;

    @Column(name = "timestamp", nullable = false)
    private Instant timestamp;

    public WorkflowTransition(Long draftId, WorkflowStatus fromStatus, WorkflowStatus toStatus, 
                             String action, Long actorId, String comment) {
        this.draftId = draftId;
        this.fromStatus = fromStatus;
        this.toStatus = toStatus;
        this.action = action;
        this.actorId = actorId;
        this.comment = comment;
        this.timestamp = Instant.now();
    }
}
