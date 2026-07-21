package ru.ildar.schoolpoint.onboarding.domain.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.BaseEntity;

import java.time.Clock;
import java.time.LocalDateTime;

@Entity
@Getter
@NoArgsConstructor
@Table(name = "invitations")
public class Invitation extends BaseEntity {

    @Column(nullable = false, length = 255)
    private String email;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InvitationType type;

    @Column(nullable = false)
    private Long organizationId;

    @Column(nullable = false, unique = true, length = 255)
    private String token;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InvitationStatus status = InvitationStatus.PENDING;

    @Column(nullable = false)
    private Long createdByUserId;

    @Column(length = 30)
    private String createdByUsername;

    @Column(length = 1000)
    private String message;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    @Column(name = "accepted_at")
    private LocalDateTime acceptedAt;

    @Column(name = "declined_at")
    private LocalDateTime declinedAt;

    @Column(name = "revoked_at")
    private LocalDateTime revokedAt;

    @Column(name = "revoked_by_id")
    private Long revokedById;

    @Column(name = "revoked_by_username", length = 30)
    private String revokedByUsername;

    @Column(name = "accepted_by_user_id")
    private Long acceptedByUserId;

    // ----- Construction setters -----

    public void setEmail(String email) { this.email = email; }
    public void setType(InvitationType type) { this.type = type; }
    public void setOrganizationId(Long organizationId) { this.organizationId = organizationId; }
    public void setToken(String token) { this.token = token; }
    public void setCreatedByUserId(Long createdByUserId) { this.createdByUserId = createdByUserId; }
    public void setCreatedByUsername(String createdByUsername) { this.createdByUsername = createdByUsername; }
    public void setMessage(String message) { this.message = message; }
    public void setExpiresAt(LocalDateTime expiresAt) { this.expiresAt = expiresAt; }

    // ----- Domain behavior methods -----

    public void accept(Long userId, Clock clock) {
        if (status != InvitationStatus.PENDING) {
            throw new IllegalStateException("Invitation is not pending, current status: " + status);
        }
        if (LocalDateTime.now(clock).isAfter(expiresAt)) {
            throw new IllegalStateException("Invitation has expired");
        }
        this.status = InvitationStatus.ACCEPTED;
        this.acceptedAt = LocalDateTime.now(clock);
        this.acceptedByUserId = userId;
    }

    public void decline(Clock clock) {
        if (status != InvitationStatus.PENDING) {
            throw new IllegalStateException("Invitation is not pending, current status: " + status);
        }
        this.status = InvitationStatus.DECLINED;
        this.declinedAt = LocalDateTime.now(clock);
    }

    public void revoke(Long revokedById, String revokedByUsername, Clock clock) {
        if (status == InvitationStatus.ACCEPTED || status == InvitationStatus.DECLINED) {
            throw new IllegalStateException("Cannot revoke processed invitation, current status: " + status);
        }
        this.status = InvitationStatus.REVOKED;
        this.revokedAt = LocalDateTime.now(clock);
        this.revokedById = revokedById;
        this.revokedByUsername = revokedByUsername;
    }

    public void expire() {
        if (status == InvitationStatus.PENDING) {
            this.status = InvitationStatus.EXPIRED;
        }
    }

    public boolean isValid(Clock clock) {
        return status == InvitationStatus.PENDING && LocalDateTime.now(clock).isBefore(expiresAt);
    }

    public boolean isExpired(Clock clock) {
        return LocalDateTime.now(clock).isAfter(expiresAt);
    }

    public boolean isProcessed() {
        return status == InvitationStatus.ACCEPTED
            || status == InvitationStatus.DECLINED
            || status == InvitationStatus.REVOKED;
    }
}