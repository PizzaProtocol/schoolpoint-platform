package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.time.Instant;
import java.util.Objects;

/**
 * TopicProposal — заявка контент-менеджера на создание темы в структуре программы.
 * <p>
 * Content Manager не может создавать Topic напрямую в опубликованной программе.
 * Вместо этого он создаёт TopicProposal, который одобряет Administrator.
 * При одобрении Topic создаётся через ADR-014 (EditableStructureService).
 */
@Entity
@Table(name = "topic_proposal")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class TopicProposal extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "program_id", nullable = false)
    private Program program;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "program_grade_subject_id", nullable = false)
    private ProgramGradeSubject programGradeSubject;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "reason", nullable = false, columnDefinition = "TEXT")
    private String reason;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private TopicProposalStatus status = TopicProposalStatus.PENDING;

    @Column(name = "reviewed_by")
    private Long reviewedBy;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    @Column(name = "review_comment", columnDefinition = "TEXT")
    private String reviewComment;

    @Column(name = "cancelled_at")
    private Instant cancelledAt;

    public static TopicProposal create(
            Program program,
            ProgramGradeSubject programGradeSubject,
            String title,
            String description,
            String reason,
            Long createdBy
    ) {
        Objects.requireNonNull(program, "program must not be null");
        Objects.requireNonNull(programGradeSubject, "programGradeSubject must not be null");
        Objects.requireNonNull(title, "title must not be null");
        if (title.isBlank()) {
            throw new BusinessException("title must not be blank");
        }
        Objects.requireNonNull(reason, "reason must not be null");
        if (reason.isBlank()) {
            throw new BusinessException("reason must not be blank");
        }
        Objects.requireNonNull(createdBy, "createdBy must not be null");

        TopicProposal proposal = new TopicProposal();
        proposal.program = program;
        proposal.programGradeSubject = programGradeSubject;
        proposal.title = title;
        proposal.description = description;
        proposal.reason = reason;
        proposal.status = TopicProposalStatus.PENDING;
        proposal.createdBy = createdBy;
        proposal.updatedBy = createdBy;
        return proposal;
    }

    public void approve(Long reviewerId, String reviewComment) {
        assertStatus(TopicProposalStatus.PENDING, "approve");
        this.status = TopicProposalStatus.APPROVED;
        this.reviewedBy = Objects.requireNonNull(reviewerId, "reviewerId must not be null");
        this.reviewedAt = Instant.now();
        this.reviewComment = reviewComment;
        this.updatedBy = reviewerId;
    }

    public void reject(Long reviewerId, String reviewComment) {
        assertStatus(TopicProposalStatus.PENDING, "reject");
        if (reviewComment == null || reviewComment.isBlank()) {
            throw new BusinessException("Rejection reason is required");
        }
        this.status = TopicProposalStatus.REJECTED;
        this.reviewedBy = Objects.requireNonNull(reviewerId, "reviewerId must not be null");
        this.reviewedAt = Instant.now();
        this.reviewComment = reviewComment;
        this.updatedBy = reviewerId;
    }

    public void cancel(Long userId) {
        assertStatus(TopicProposalStatus.PENDING, "cancel");
        this.status = TopicProposalStatus.CANCELLED;
        this.cancelledAt = Instant.now();
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    private void assertStatus(TopicProposalStatus expected, String action) {
        if (this.status != expected) {
            throw new BusinessException(
                    "Cannot " + action + " topic proposal: status is " + this.status
                            + ", expected " + expected);
        }
    }

    public boolean isPending() {
        return this.status == TopicProposalStatus.PENDING;
    }
}
