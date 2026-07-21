package ru.ildar.schoolpoint.cmf.domain.valueobject;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.WorkflowStatus;

import java.time.Instant;

@Embeddable
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class WorkflowState {

    @Enumerated(EnumType.STRING)
    @Column(name = "workflow_status", nullable = false, length = 30)
    private WorkflowStatus status = WorkflowStatus.DRAFT;

    @Column(name = "last_transition_at")
    private Instant lastTransitionAt;

    public WorkflowState(WorkflowStatus status) {
        if (status == null) {
            throw new IllegalArgumentException("WorkflowStatus cannot be null");
        }
        this.status = status;
        this.lastTransitionAt = Instant.now();
    }

    public void transition(WorkflowStatus newStatus) {
        if (newStatus == null) {
            throw new IllegalArgumentException("WorkflowStatus cannot be null");
        }
        this.status = newStatus;
        this.lastTransitionAt = Instant.now();
    }
}
