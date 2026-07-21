package ru.ildar.schoolpoint.user.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.BaseEntity;

import java.time.LocalDateTime;
import java.util.Objects;

/**
 * Append-only audit entry for a user status transition.
 *
 * <p>Records:
 * <ul>
 *   <li>which user changed status</li>
 *   <li>old and new status</li>
 *   <li>reason (optional)</li>
 *   <li>who performed the transition (system if {@code null})</li>
 *   <li>when the transition occurred</li>
 * </ul>
 *
 * <p>Mutability contract: entries are constructor-driven and immutable after
 * persistence. No public setters are exposed. This is a pragmatic audit table,
 * not event sourcing or CQRS.
 */
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(
    name = "user_status_history",
    indexes = {
        @Index(name = "idx_user_status_history_user", columnList = "user_id"),
        @Index(name = "idx_user_status_history_changed_at", columnList = "changed_at")
    }
)
public class UserStatusHistory extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, updatable = false)
    private UserEntity user;

    @Enumerated(EnumType.STRING)
    @Column(name = "old_status", length = 50, updatable = false)
    private UserStatus oldStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "new_status", nullable = false, length = 50, updatable = false)
    private UserStatus newStatus;

    @Column(name = "reason", length = 500, updatable = false)
    private String reason;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "changed_by", updatable = false)
    private UserEntity changedBy;

    @Column(name = "changed_at", nullable = false, updatable = false)
    private LocalDateTime changedAt;

    public UserStatusHistory(UserEntity user,
                             UserStatus oldStatus,
                             UserStatus newStatus,
                             String reason,
                             UserEntity changedBy,
                             LocalDateTime changedAt) {
        this.user = Objects.requireNonNull(user, "user");
        this.oldStatus = oldStatus;
        this.newStatus = Objects.requireNonNull(newStatus, "newStatus");
        this.reason = reason;
        this.changedBy = changedBy;
        this.changedAt = Objects.requireNonNull(changedAt, "changedAt");
    }
}
