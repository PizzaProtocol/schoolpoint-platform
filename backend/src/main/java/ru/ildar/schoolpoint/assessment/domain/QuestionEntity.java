package ru.ildar.schoolpoint.assessment.domain;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;
import ru.ildar.schoolpoint.audit.annotation.AuditableEntity;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.domain.model.Exercise;

/**
 * Aggregate root for a question with versioned content.
 *
 * <p>Lifecycle rules:
 * <ul>
 *   <li>At most one DRAFT version per question.</li>
 *   <li>At most one PUBLISHED version per question.</li>
 *   <li>Publishing a new DRAFT auto-archives the previous PUBLISHED version.</li>
 *   <li>New DRAFT is always created from the last PUBLISHED version (not from the latest version overall).</li>
 * </ul>
 */
@Entity(name = "AssessmentQuestionEntity")
@Table(name = "question")
@EntityListeners(AuditingEntityListener.class)
public class QuestionEntity implements AuditableEntity {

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

    @ManyToOne(fetch = FetchType.LAZY, optional = true)
    @JoinColumn(name = "exercise_id")
    private Exercise exercise;

    @OneToMany(mappedBy = "question", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("versionNumber ASC")
    private List<QuestionVersionEntity> versions = new ArrayList<>();

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    protected QuestionEntity() {
    }

    public QuestionEntity(Long createdBy) {
        Objects.requireNonNull(createdBy, "createdBy must not be null");
        this.id = UUID.randomUUID();
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public boolean hasDraftVersion() {
        return versions.stream().anyMatch(v -> v.getStatus() == QuestionStatus.DRAFT);
    }

    public Optional<QuestionVersionEntity> getCurrentVersion() {
        return versions.stream()
                .max(Comparator.comparingInt(QuestionVersionEntity::getVersionNumber));
    }

    /**
     * Returns the latest PUBLISHED version.
     *
     * @throws IllegalStateException if multiple PUBLISHED versions exist (data integrity violation)
     */
    public Optional<QuestionVersionEntity> getPublishedVersion() {
        List<QuestionVersionEntity> published = versions.stream()
                .filter(v -> v.getStatus() == QuestionStatus.PUBLISHED)
                .toList();

        if (published.size() > 1) {
            throw new IllegalStateException(
                    "Question " + id + " has " + published.size()
                            + " PUBLISHED versions. Expected at most 1.");
        }

        return published.isEmpty() ? Optional.empty() : Optional.of(published.get(published.size() - 1));
    }

    public Optional<QuestionVersionEntity> findVersion(UUID versionId) {
        Objects.requireNonNull(versionId, "versionId must not be null");
        return versions.stream()
                .filter(v -> v.getId().equals(versionId))
                .findFirst();
    }

    public QuestionVersionEntity getVersionById(UUID versionId) {
        return findVersion(versionId)
                .orElseThrow(() -> new NotFoundException("Version not found: " + versionId));
    }

    private void ensureNoDraftVersion() {
        if (hasDraftVersion()) {
            throw new ConflictException("Question already has a draft version", "DRAFT_ALREADY_EXISTS");
        }
    }

    private int nextVersionNumber() {
        return versions.stream()
                .mapToInt(QuestionVersionEntity::getVersionNumber)
                .max()
                .orElse(0) + 1;
    }

    /**
     * Archives all PUBLISHED versions except the one being published.
     * Enforces the invariant: at most one PUBLISHED version.
     *
     * @throws IllegalStateException if more than one PUBLISHED version exists before archiving
     */
    private void archivePublishedVersions(UUID excludeVersionId) {
        long publishedCount = versions.stream()
                .filter(v -> v.getStatus() == QuestionStatus.PUBLISHED)
                .count();

        if (publishedCount > 1) {
            throw new IllegalStateException(
                    "Question " + id + " has " + publishedCount
                            + " PUBLISHED versions. Expected at most 1.");
        }

        versions.stream()
                .filter(v -> v.getStatus() == QuestionStatus.PUBLISHED && !v.getId().equals(excludeVersionId))
                .forEach(v -> v.archive());
    }

    public QuestionVersionEntity addNewVersion(String title, String questionText, String explanation,
                                                QuestionType questionType, int difficultyLevel,
                                                int points, Integer xpReward,
                                                Long subjectId, Long topicId, Long chapterId,
                                                ContentScope contentScope) {
        return addNewVersion(title, questionText, explanation, questionType, difficultyLevel,
                points, xpReward, subjectId, topicId, chapterId, contentScope, AnswerFeedbackMode.IMMEDIATE);
    }

    public QuestionVersionEntity addNewVersion(String title, String questionText, String explanation,
                                                QuestionType questionType, int difficultyLevel,
                                                int points, Integer xpReward,
                                                Long subjectId, Long topicId, Long chapterId,
                                                ContentScope contentScope, AnswerFeedbackMode answerFeedbackMode) {
        Objects.requireNonNull(questionType, "questionType must not be null");
        Objects.requireNonNull(contentScope, "contentScope must not be null");

        ensureNoDraftVersion();

        int nextVersionNumber = nextVersionNumber();

        QuestionVersionEntity questionVersion = new QuestionVersionEntity(
                this, nextVersionNumber, title, questionText, explanation,
                questionType, difficultyLevel, points, xpReward,
                subjectId, topicId, chapterId,
                QuestionStatus.DRAFT, contentScope, answerFeedbackMode);
        versions.add(questionVersion);
        return questionVersion;
    }

    /**
     * Creates a new DRAFT version by copying the current PUBLISHED version.
     *
     * <p>Business rule: DRAFT is always created from the last published version,
     * not from the latest version (which could be ARCHIVED or another DRAFT).
     * This ensures the draft always starts from a stable published baseline.
     */
    public QuestionVersionEntity createDraftFromCurrent() {
        QuestionVersionEntity source = getPublishedVersion()
                .orElseThrow(() -> new NotFoundException(
                        "Question has no published version to create a draft from"));

        ensureNoDraftVersion();

        int nextVersionNumber = nextVersionNumber();
        QuestionVersionEntity draft = source.copyAsDraft(this, nextVersionNumber);
        versions.add(draft);
        return draft;
    }

    public QuestionVersionEntity publishVersion(UUID versionId) {
        QuestionVersionEntity version = getVersionById(versionId);

        QuestionVersionEntity current = getCurrentVersion()
                .orElseThrow(() -> new NotFoundException("Question has no versions"));

        if (!current.getId().equals(versionId)) {
            throw new ConflictException(
                    "Only the current version can be published",
                    "VERSION_NOT_CURRENT");
        }

        if (version.getStatus() != QuestionStatus.DRAFT) {
            throw new ConflictException(
                    "Only DRAFT versions can be published, but status is " + version.getStatus(),
                    "DRAFT_REQUIRED");
        }

        archivePublishedVersions(versionId);
        version.publish();
        return version;
    }

    public QuestionVersionEntity archiveVersion(UUID versionId) {
        QuestionVersionEntity version = getVersionById(versionId);

        if (version.getStatus() != QuestionStatus.PUBLISHED) {
            throw new ConflictException(
                    "Only PUBLISHED versions can be archived, but status is " + version.getStatus(),
                    "ARCHIVE_REQUIRED");
        }

        version.archive();
        return version;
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

    public Exercise getExercise() {
        return exercise;
    }

    /**
     * Changes the exercise this question belongs to (ownership migration).
     *
     * @param exercise the new exercise, must not be null
     */
    public void changeExercise(Exercise exercise) {
        Objects.requireNonNull(exercise, "Exercise must not be null");
        this.exercise = exercise;
    }

    public void publish(Integer versionNumber, UUID snapshotId, Long publishedBy) {
        this.publishedVersion = versionNumber;
        this.snapshotId = snapshotId;
        this.updatedBy = publishedBy;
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

    public List<QuestionVersionEntity> getVersions() {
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
        if (!(o instanceof QuestionEntity that)) return false;
        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }

    @Override
    public AuditEventType auditCreateEvent() { return AuditEventType.QUESTION_CREATED; }

    @Override
    public AuditEventType auditUpdateEvent() { return AuditEventType.QUESTION_UPDATED; }

    @Override
    public AuditEventType auditDeleteEvent() { return AuditEventType.QUESTION_DELETED; }

    @Override
    public String auditResourceType() { return "QUESTION"; }

    @Override
    public String auditResourceId() { return id != null ? id.toString() : null; }

    @Override
    public String auditResourceName() {
        return getCurrentVersion().map(QuestionVersionEntity::getTitle).orElse(null);
    }
}
