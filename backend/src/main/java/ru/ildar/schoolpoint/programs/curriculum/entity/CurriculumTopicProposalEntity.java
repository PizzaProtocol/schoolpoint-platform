package ru.ildar.schoolpoint.programs.curriculum.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.programs.curriculum.enums.CurriculumTopicProposalStatus;

import java.time.Instant;

@Getter
@NoArgsConstructor
@Entity(name = "ProgramCurriculumTopicProposalEntity")
@Table(
    name = "program_curriculum_topic_proposal",
    indexes = {
        @Index(name = "idx_proposal_status", columnList = "status"),
        @Index(name = "idx_proposal_creator", columnList = "created_by"),
        @Index(name = "idx_proposal_reviewer", columnList = "reviewed_by"),
        @Index(name = "idx_proposal_curriculum_grade_subject", columnList = "curriculum_grade_subject_id")
    }
)
public class CurriculumTopicProposalEntity extends BaseEntity {

    @Column(nullable = false, length = 255)
    private String name;

    @Column(length = 50)
    private String code;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(columnDefinition = "TEXT")
    private String comment;

    @Column(name = "curriculum_grade_subject_id", nullable = false)
    private Long curriculumGradeSubjectId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private CurriculumTopicProposalStatus status = CurriculumTopicProposalStatus.NEW;

    @Column(name = "rejection_reason", columnDefinition = "TEXT")
    private String rejectionReason;

    @Column(name = "topic_id")
    private Long topicId;

    @Column(name = "created_by", nullable = false)
    private Long createdBy;

    @Column(name = "reviewed_by")
    private Long reviewedBy;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    public CurriculumTopicProposalEntity(String name, String code, String description,
                                          String comment, Long curriculumGradeSubjectId,
                                          Long createdBy) {
        setName(name);
        this.code = code;
        this.description = description;
        this.comment = comment;
        setCurriculumGradeSubjectId(curriculumGradeSubjectId);
        this.createdBy = createdBy;
        this.status = CurriculumTopicProposalStatus.NEW;
    }

    public void startReview() {
        if (this.status != CurriculumTopicProposalStatus.NEW) {
            throw new BusinessException("Only NEW proposals can be moved to review");
        }
        this.status = CurriculumTopicProposalStatus.IN_REVIEW;
    }

    public void approve(Long topicId, Long reviewerId, Instant reviewedAt) {
        if (this.topicId != null) {
            throw new BusinessException("Topic already approved for this proposal");
        }
        if (this.status != CurriculumTopicProposalStatus.IN_REVIEW) {
            throw new BusinessException("Proposal must be in REVIEW status to approve");
        }
        if (topicId == null) {
            throw new BusinessException("topicId must not be null");
        }
        if (reviewerId == null) {
            throw new BusinessException("reviewerId must not be null");
        }
        if (reviewedAt == null) {
            throw new BusinessException("reviewedAt must not be null");
        }
        this.topicId = topicId;
        this.status = CurriculumTopicProposalStatus.APPROVED;
        this.reviewedBy = reviewerId;
        this.reviewedAt = reviewedAt;
    }

    public void reject(String rejectionReason, Long reviewerId, Instant reviewedAt) {
        if (this.status != CurriculumTopicProposalStatus.IN_REVIEW) {
            throw new BusinessException("Proposal must be in REVIEW status to reject");
        }
        if (rejectionReason == null || rejectionReason.isBlank()) {
            throw new BusinessException("rejectionReason must not be null or blank");
        }
        if (reviewerId == null) {
            throw new BusinessException("reviewerId must not be null");
        }
        if (reviewedAt == null) {
            throw new BusinessException("reviewedAt must not be null");
        }
        this.rejectionReason = rejectionReason;
        this.status = CurriculumTopicProposalStatus.REJECTED;
        this.reviewedBy = reviewerId;
        this.reviewedAt = reviewedAt;
    }

    private void setName(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Topic name must not be null or blank");
        }
        this.name = name.trim();
    }

    private void setCurriculumGradeSubjectId(Long curriculumGradeSubjectId) {
        if (curriculumGradeSubjectId == null) {
            throw new IllegalArgumentException("Curriculum grade subject ID must not be null");
        }
        this.curriculumGradeSubjectId = curriculumGradeSubjectId;
    }
}
