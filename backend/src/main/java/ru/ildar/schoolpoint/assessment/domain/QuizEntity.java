package ru.ildar.schoolpoint.assessment.domain;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;
import ru.ildar.schoolpoint.audit.annotation.AuditableEntity;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

@Entity
@Table(name = "quiz")
@EntityListeners(AuditingEntityListener.class)
public class QuizEntity implements AuditableEntity {

    @Id
    private UUID id;

    @Column(name = "created_by", nullable = false)
    private Long createdBy;

    @Column(name = "updated_by")
    private Long updatedBy;

    @Column(name = "current_version", nullable = false)
    private Integer currentVersion = 0;

    @Column(name = "published_version")
    private Integer publishedVersion;

    @Column(name = "snapshot_id")
    private UUID snapshotId;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @Column(name = "is_deleted", nullable = false)
    private Boolean isDeleted = false;

    @OneToMany(mappedBy = "quiz", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("versionNumber ASC")
    private List<QuizVersionEntity> versions = new ArrayList<>();

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    protected QuizEntity() {
    }

    public QuizEntity(Long createdBy) {
        Objects.requireNonNull(createdBy, "createdBy must not be null");
        this.id = UUID.randomUUID();
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public QuizVersionEntity addNewVersion(String title, String description,
                                           QuizType quizType, QuizStatus status,
                                           Integer timeLimitMinutes, Integer attemptLimit,
                                           boolean randomOrder, boolean shuffleAnswers,
                                           Integer passingScorePercent,
                                           Long updatedBy) {
        int nextVersionNumber = versions.stream()
                .mapToInt(QuizVersionEntity::getVersionNumber)
                .max()
                .orElse(0) + 1;

        QuizVersionEntity version = new QuizVersionEntity(
                this, nextVersionNumber, title, description, quizType, status,
                timeLimitMinutes, attemptLimit, randomOrder, shuffleAnswers,
                passingScorePercent);
        versions.add(version);
        this.currentVersion = nextVersionNumber;
        this.updatedBy = updatedBy;
        return version;
    }

    public QuizVersionEntity requireVersion(int versionNumber) {
        return versions.stream()
                .filter(v -> v.getVersionNumber() == versionNumber)
                .findFirst()
                .orElseThrow(() -> new NotFoundException(
                        "Version " + versionNumber + " not found"));
    }

    public QuizQuestionEntity addQuestion(int versionNumber, UUID questionVersionId, int orderNumber,
                                           Integer customPoints, Integer xpReward, boolean required) {
        QuizVersionEntity version = requireVersion(versionNumber);
        return version.addQuestion(questionVersionId, orderNumber, customPoints, xpReward, required);
    }

    public void removeQuestion(int versionNumber, UUID questionVersionId) {
        QuizVersionEntity version = requireVersion(versionNumber);
        version.removeQuestion(questionVersionId);
    }

    public void submitVersionForReview(int versionNumber) {
        QuizVersionEntity version = requireVersion(versionNumber);
        version.submitForReview();
    }

    public void publishVersion(int versionNumber, Long publishedBy) {
        QuizVersionEntity version = requireVersion(versionNumber);

        if (publishedVersion != null && !publishedVersion.equals(versionNumber)) {
            QuizVersionEntity previousPublished = requireVersion(publishedVersion);
            previousPublished.archive();
        }

        version.publish();

        this.publishedVersion = versionNumber;
        this.updatedBy = publishedBy;
    }

    public void archiveVersion(int versionNumber) {
        QuizVersionEntity version = requireVersion(versionNumber);

        if (currentVersion != null && currentVersion.equals(versionNumber)) {
            throw new BusinessException(
                    "Cannot archive the current version. Create a new version first.");
        }

        version.archive();

        if (publishedVersion != null && publishedVersion.equals(versionNumber)) {
            this.publishedVersion = null;
        }
    }

    public void assertOwner(Long userId) {
        if (!this.createdBy.equals(userId)) {
            throw new BusinessException(
                    "Access denied: you do not own this quiz");
        }
    }

    public Optional<QuizVersionEntity> getCurrentVersion() {
        if (currentVersion == null || currentVersion <= 0) {
            return Optional.empty();
        }
        return versions.stream()
                .filter(v -> v.getVersionNumber() == currentVersion)
                .findFirst();
    }

    public void markDeleted(Long userId) {
        this.deletedAt = Instant.now();
        this.isDeleted = true;
        this.updatedBy = userId;
    }

    public void restore(Long userId) {
        this.deletedAt = null;
        this.isDeleted = false;
        this.updatedBy = userId;
    }

    public boolean isDeleted() {
        return Boolean.TRUE.equals(isDeleted);
    }

    public UUID getId() {
        return id;
    }

    public Long getCreatedBy() {
        return createdBy;
    }

    public Long getUpdatedBy() {
        return updatedBy;
    }

    public Integer getCurrentVersionNumber() {
        return currentVersion;
    }

    public Integer getPublishedVersionNumber() {
        return publishedVersion;
    }

    public UUID getSnapshotId() {
        return snapshotId;
    }

    public Instant getDeletedAt() {
        return deletedAt;
    }

    public Boolean getIsDeleted() {
        return isDeleted;
    }

    public List<QuizVersionEntity> getVersions() {
        return Collections.unmodifiableList(versions);
    }

    public Long getVersion() {
        return version;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof QuizEntity that)) return false;
        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }

    @Override
    public AuditEventType auditCreateEvent() { return AuditEventType.QUIZ_CREATED; }

    @Override
    public AuditEventType auditUpdateEvent() { return AuditEventType.QUIZ_UPDATED; }

    @Override
    public AuditEventType auditDeleteEvent() { return AuditEventType.QUIZ_DELETED; }

    @Override
    public String auditResourceType() { return "QUIZ"; }

    @Override
    public String auditResourceId() { return id != null ? id.toString() : null; }

    @Override
    public String auditResourceName() {
        return getCurrentVersion().map(QuizVersionEntity::getTitle).orElse(null);
    }
}
