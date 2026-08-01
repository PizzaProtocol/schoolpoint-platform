package ru.ildar.schoolpoint.user.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.common.entity.BaseEntity;

import java.time.Instant;

/**
 * Snapshot of a previous password hash, recorded when a user's password
 * changes. Used to support reuse-prevention policies and password history
 * reporting. Persistence is feature-flagged via {@code app.password.history.enabled}.
 */
@Entity
@Getter
@NoArgsConstructor
@Table(name = "password_history")
public class PasswordHistoryEntity extends BaseEntity {

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "password_hash", nullable = false, length = 255)
    private String passwordHash;

    @Column(name = "changed_at", nullable = false)
    private Instant changedAt;

    @Column(name = "changed_by_user_id")
    private Long changedByUserId;

    @Column(name = "changed_by_username", length = 255)
    private String changedByUsername;

    @Enumerated(EnumType.STRING)
    @Column(name = "change_reason", length = 50)
    private PasswordChangeReason changeReason;

    public PasswordHistoryEntity(Long userId, String passwordHash, Instant changedAt,
                                 Long changedByUserId, String changedByUsername,
                                 PasswordChangeReason changeReason) {
        this.userId = userId;
        this.passwordHash = passwordHash;
        this.changedAt = changedAt;
        this.changedByUserId = changedByUserId;
        this.changedByUsername = changedByUsername;
        this.changeReason = changeReason;
    }
}
