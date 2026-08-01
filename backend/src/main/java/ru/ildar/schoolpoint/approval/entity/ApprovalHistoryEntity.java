package ru.ildar.schoolpoint.approval.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.approval.enums.ApprovalHistoryEvent;
import ru.ildar.schoolpoint.approval.enums.ApprovalStatus;

@Entity
@Table(name = "approval_history")
@Getter
@NoArgsConstructor
public class ApprovalHistoryEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "request_id", nullable = false)
    private Long requestId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ApprovalHistoryEvent event;

    @Enumerated(EnumType.STRING)
    @Column(name = "old_status", length = 20)
    private ApprovalStatus oldStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "new_status", length = 20)
    private ApprovalStatus newStatus;

    @Column(name = "performed_by", nullable = false)
    private Long performedBy;

    @Column(columnDefinition = "TEXT")
    private String comment;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public ApprovalHistoryEntity(
            Long requestId,
            ApprovalHistoryEvent event,
            ApprovalStatus oldStatus,
            ApprovalStatus newStatus,
            Long performedBy,
            String comment
    ) {
        this.requestId = requestId;
        this.event = event;
        this.oldStatus = oldStatus;
        this.newStatus = newStatus;
        this.performedBy = performedBy;
        this.comment = comment;
    }

    @PrePersist
    private void prePersist() {
        this.createdAt = Instant.now();
    }
}
