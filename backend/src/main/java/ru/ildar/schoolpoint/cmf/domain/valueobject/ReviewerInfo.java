package ru.ildar.schoolpoint.cmf.domain.valueobject;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Embeddable
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ReviewerInfo {

    @Column(name = "reviewer_id")
    private Long reviewerId;

    @Column(name = "assigned_at")
    private Instant assignedAt;

    @Column(name = "assigned_by_id")
    private Long assignedById;

    public ReviewerInfo(Long reviewerId, Long assignedById) {
        if (reviewerId == null) {
            throw new IllegalArgumentException("ReviewerId cannot be null");
        }
        if (assignedById == null) {
            throw new IllegalArgumentException("AssignedById cannot be null");
        }
        this.reviewerId = reviewerId;
        this.assignedById = assignedById;
        this.assignedAt = Instant.now();
    }
}
