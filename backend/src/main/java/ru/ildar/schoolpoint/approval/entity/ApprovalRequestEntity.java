package ru.ildar.schoolpoint.approval.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.approval.enums.ApprovalAction;
import ru.ildar.schoolpoint.approval.enums.ApprovalStatus;
import ru.ildar.schoolpoint.approval.enums.Operation;
import ru.ildar.schoolpoint.approval.exception.IllegalTransitionException;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

@Entity
@Table(name = "approval_request")
@Getter
@NoArgsConstructor
public class ApprovalRequestEntity extends ContentBaseEntity {

    @Column(name = "resource_type", nullable = false, length = 100)
    // TODO: Consider replacing String with ResourceType + AttributeConverter<ResourceType, String>.
    // ResourceType already exists as a value object with validation. An AttributeConverter would
    // enforce type safety at the entity level while keeping the VARCHAR(100) column unchanged.
    // Postponed because it touches the mapper (MapStruct needs @Mapping for the converter),
    // all handler call sites that pass raw strings, and the search query parameter type.
    private String resourceType;

    @Enumerated(EnumType.STRING)
    @Column(name = "operation", nullable = false, length = 20)
    private Operation operation;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private ApprovalStatus status = ApprovalStatus.DRAFT;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(columnDefinition = "jsonb")
    // TODO: Consider replacing String with JsonNode (or Hibernate's @Type(JsonType.class) for
    // binary-safe JSONB storage). The handlers already parse via ObjectMapper.readValue/readTree,
    // so storing as JsonNode would eliminate redundant deserialization. Postponed because:
    // 1. The DTO layer (CreateApprovalRequest/UpdateApprovalRequest) uses String payload and
    //    changing the DTO type would break the public API contract.
    // 2. Migration from TEXT/varchar to native JSONB column type requires a Flyway/Liquibase
    //    migration script and a backfill for existing rows.
    // 3. H2 test dialect doesn't support native JSONB storage; tests would need rewriting.
    private String payload;

    @Column(name = "target_resource_id")
    private Long targetResourceId;

    @Column(name = "assigned_to")
    private Long assignedTo;

    @Column(name = "approved_by")
    private Long approvedBy;

    @Column(name = "approved_at")
    private Instant approvedAt;

    @Column(name = "implemented_at")
    private Instant implementedAt;

    @Column(name = "cancelled_at")
    private Instant cancelledAt;

    @Column(name = "cancelled_by")
    private Long cancelledBy;

    @Column(name = "execution_attempts", nullable = false)
    private int executionAttempts = 0;

    @Column(name = "last_error", columnDefinition = "TEXT")
    private String lastError;

    public static ApprovalRequestEntity create(
            String resourceType,
            Operation operation,
            String title,
            String description,
            String payload,
            Long targetResourceId,
            Long createdBy
    ) {
        ApprovalRequestEntity entity = new ApprovalRequestEntity();
        entity.resourceType = resourceType;
        entity.operation = operation;
        entity.title = title;
        entity.description = description;
        entity.payload = payload;
        entity.targetResourceId = targetResourceId;
        entity.createdBy = createdBy;
        entity.updatedBy = createdBy;
        entity.status = ApprovalStatus.DRAFT;
        return entity;
    }

    public void transition(ApprovalAction action, Long userId) {
        switch (action) {
            case SUBMIT -> markNew(userId);
            case START_REVIEW -> {
                assignTo(userId);
                markInReview(userId);
            }
            case APPROVE -> markApproved(userId);
            case REJECT -> markRejected(userId);
            case CANCEL -> markCancelled(userId);
        }
    }

    public void updateContent(String title, String description, String payload, Long updatedBy) {
        assertStatus(ApprovalStatus.DRAFT, "update content");
        this.title = title;
        this.description = description;
        this.payload = payload;
        this.updatedBy = updatedBy;
    }

    public void assignTo(Long assignedTo) {
        this.assignedTo = assignedTo;
    }

    public void markNew(Long updatedBy) {
        assertStatus(ApprovalStatus.DRAFT, "submit");
        this.status = ApprovalStatus.NEW;
        this.updatedBy = updatedBy;
    }

    public void markInReview(Long updatedBy) {
        assertStatus(ApprovalStatus.NEW, "start review");
        this.status = ApprovalStatus.IN_REVIEW;
        this.updatedBy = updatedBy;
    }

    public void markApproved(Long approvedBy) {
        assertStatus(ApprovalStatus.IN_REVIEW, "approve");
        this.status = ApprovalStatus.APPROVED;
        this.approvedBy = approvedBy;
        this.approvedAt = Instant.now();
        this.updatedBy = approvedBy;
    }

    public void markImplemented(Long updatedBy) {
        assertStatus(ApprovalStatus.APPROVED, "implement");
        this.status = ApprovalStatus.IMPLEMENTED;
        this.implementedAt = Instant.now();
        this.updatedBy = updatedBy;
        this.lastError = null;
        this.executionAttempts = 0;
    }

    public void markRejected(Long updatedBy) {
        assertStatus(ApprovalStatus.IN_REVIEW, "reject");
        this.status = ApprovalStatus.REJECTED;
        this.updatedBy = updatedBy;
    }

    public void markCancelled(Long cancelledBy) {
        if (this.status == ApprovalStatus.IMPLEMENTED) {
            throw new IllegalTransitionException(this.status, "cancel", ApprovalStatus.CANCELLED);
        }
        this.status = ApprovalStatus.CANCELLED;
        this.cancelledAt = Instant.now();
        this.cancelledBy = cancelledBy;
        this.updatedBy = cancelledBy;
    }

    public void recordFailedAttempt(String error) {
        this.executionAttempts++;
        this.lastError = error;
    }

    private void assertStatus(ApprovalStatus expected, String actionDescription) {
        if (this.status != expected) {
            throw new IllegalTransitionException(this.status, actionDescription, expected);
        }
    }
}
