package ru.ildar.schoolpoint.cmf.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.*;
import ru.ildar.schoolpoint.cmf.domain.valueobject.*;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "draft", uniqueConstraints = {
    @UniqueConstraint(name = "uk_draft_content_type_content_id", columnNames = {"content_type", "content_id"})
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Draft extends ContentBaseEntity {

    @Embedded
    private ContentReference contentReference;

    @Embedded
    private WorkflowState workflowState;

    @Embedded
    private Ownership ownership;

    @Embedded
    private Visibility visibility;

    @Column(name = "content_data", nullable = false, columnDefinition = "jsonb")
    private String contentData;

    @OneToMany(mappedBy = "draftId", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("timestamp ASC")
    private List<WorkflowTransition> transitions = new ArrayList<>();

    public Draft(ContentType contentType, Long contentId, Long authorId, String contentData, VisibilityScope visibilityScope) {
        super();
        this.contentReference = new ContentReference(contentType, contentId);
        this.workflowState = new WorkflowState(WorkflowStatus.DRAFT);
        this.ownership = new Ownership(authorId);
        this.visibility = new Visibility(visibilityScope);
        this.contentData = contentData;
        this.createdBy = authorId;
        this.updatedBy = authorId;
    }

    public void updateContent(String newContentData, Long userId) {
        ensureEditable();
        this.contentData = newContentData;
        this.updatedBy = userId;
        this.updatedAt = Instant.now();
    }

    public void submit(Long userId) {
        ensureStatus(WorkflowStatus.DRAFT);
        WorkflowStatus oldStatus = this.workflowState.getStatus();
        this.workflowState.transition(WorkflowStatus.SUBMITTED);
        this.transitions.add(new WorkflowTransition(
            getId(), oldStatus, WorkflowStatus.SUBMITTED, "submit", userId, null
        ));
        this.updatedBy = userId;
        this.updatedAt = Instant.now();
    }

    public void assignReviewer(Long userId) {
        ensureStatus(WorkflowStatus.SUBMITTED);
        WorkflowStatus oldStatus = this.workflowState.getStatus();
        this.workflowState.transition(WorkflowStatus.UNDER_REVIEW);
        this.transitions.add(new WorkflowTransition(
            getId(), oldStatus, WorkflowStatus.UNDER_REVIEW, "assign_reviewer", userId, null
        ));
        this.updatedBy = userId;
        this.updatedAt = Instant.now();
    }

    public void approve(Long userId) {
        ensureStatus(WorkflowStatus.UNDER_REVIEW);
        WorkflowStatus oldStatus = this.workflowState.getStatus();
        this.workflowState.transition(WorkflowStatus.APPROVED);
        this.transitions.add(new WorkflowTransition(
            getId(), oldStatus, WorkflowStatus.APPROVED, "approve", userId, null
        ));
        this.updatedBy = userId;
        this.updatedAt = Instant.now();
    }

    public void requestChanges(Long userId, String comment) {
        ensureStatus(WorkflowStatus.UNDER_REVIEW);
        WorkflowStatus oldStatus = this.workflowState.getStatus();
        this.workflowState.transition(WorkflowStatus.CHANGES_REQUESTED);
        this.transitions.add(new WorkflowTransition(
            getId(), oldStatus, WorkflowStatus.CHANGES_REQUESTED, "request_changes", userId, comment
        ));
        this.updatedBy = userId;
        this.updatedAt = Instant.now();
    }

    public void reject(Long userId, String comment) {
        ensureStatus(WorkflowStatus.UNDER_REVIEW);
        WorkflowStatus oldStatus = this.workflowState.getStatus();
        this.workflowState.transition(WorkflowStatus.REJECTED);
        this.transitions.add(new WorkflowTransition(
            getId(), oldStatus, WorkflowStatus.REJECTED, "reject", userId, comment
        ));
        this.updatedBy = userId;
        this.updatedAt = Instant.now();
    }

    public void publish(Long publisherId) {
        ensureStatus(WorkflowStatus.APPROVED);
        WorkflowStatus oldStatus = this.workflowState.getStatus();
        this.workflowState.transition(WorkflowStatus.PUBLISHED);
        this.ownership.setPublisher(publisherId);
        this.transitions.add(new WorkflowTransition(
            getId(), oldStatus, WorkflowStatus.PUBLISHED, "publish", publisherId, null
        ));
        this.updatedBy = publisherId;
        this.updatedAt = Instant.now();
    }

    public void archive(Long userId) {
        ensureStatus(WorkflowStatus.PUBLISHED);
        WorkflowStatus oldStatus = this.workflowState.getStatus();
        this.workflowState.transition(WorkflowStatus.ARCHIVED);
        this.transitions.add(new WorkflowTransition(
            getId(), oldStatus, WorkflowStatus.ARCHIVED, "archive", userId, null
        ));
        this.updatedBy = userId;
        this.updatedAt = Instant.now();
    }

    public void restore(Long userId) {
        ensureStatus(WorkflowStatus.ARCHIVED);
        WorkflowStatus oldStatus = this.workflowState.getStatus();
        this.workflowState.transition(WorkflowStatus.DRAFT);
        this.transitions.add(new WorkflowTransition(
            getId(), oldStatus, WorkflowStatus.DRAFT, "restore", userId, null
        ));
        this.updatedBy = userId;
        this.updatedAt = Instant.now();
    }

    public void changeVisibility(VisibilityScope newScope, Long userId) {
        this.visibility.changeScope(newScope);
        this.updatedBy = userId;
        this.updatedAt = Instant.now();
    }

    public ContentType getContentType() {
        return contentReference.getContentType();
    }

    public Long getContentId() {
        return contentReference.getContentId();
    }

    public WorkflowStatus getWorkflowStatus() {
        return workflowState.getStatus();
    }

    public Long getAuthorId() {
        return ownership.getAuthorId();
    }

    public Long getPublisherId() {
        return ownership.getPublisherId();
    }

    public VisibilityScope getVisibilityScope() {
        return visibility.getScope();
    }

    private void ensureEditable() {
        WorkflowStatus status = this.workflowState.getStatus();
        if (status == WorkflowStatus.PUBLISHED || 
            status == WorkflowStatus.ARCHIVED || 
            status == WorkflowStatus.UNDER_REVIEW) {
            throw new IllegalStateException("Draft cannot be edited in status: " + status);
        }
    }

    private void ensureStatus(WorkflowStatus expectedStatus) {
        if (this.workflowState.getStatus() != expectedStatus) {
            throw new IllegalStateException(
                "Expected status " + expectedStatus + " but was " + this.workflowState.getStatus()
            );
        }
    }
}
