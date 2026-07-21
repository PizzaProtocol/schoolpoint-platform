package ru.ildar.schoolpoint.auth.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "email_change_requests")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class EmailChangeRequestEntity {

    @Id
    @Column(name = "id", updatable = false, nullable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "current_email", nullable = false, length = 255)
    private String currentEmail;

    @Column(name = "new_email", nullable = false, length = 255)
    private String newEmail;

    @Column(name = "token_hash", nullable = false, unique = true, length = 64)
    private String tokenHash;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "confirmed_at")
    private Instant confirmedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 50)
    private EmailChangeStatus status;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public EmailChangeRequestEntity(Long userId, String currentEmail, String newEmail, String tokenHash, Instant expiresAt, Instant createdAt) {
        this.id = UUID.randomUUID();
        this.userId = Objects.requireNonNull(userId, "userId must not be null");
        this.currentEmail = currentEmail;
        this.newEmail = newEmail;
        this.tokenHash = Objects.requireNonNull(tokenHash, "tokenHash must not be null");
        this.expiresAt = Objects.requireNonNull(expiresAt, "expiresAt must not be null");
        this.confirmedAt = null;
        this.status = EmailChangeStatus.PENDING;
        this.createdAt = Objects.requireNonNull(createdAt, "createdAt must not be null");
    }

    public boolean isExpired(Instant now) {
        Objects.requireNonNull(now, "now must not be null");
        return expiresAt != null && !now.isBefore(expiresAt);
    }

    public boolean isPending() {
        return status == EmailChangeStatus.PENDING;
    }

    public boolean isConfirmed() {
        return status == EmailChangeStatus.CONFIRMED;
    }

    public boolean isCancelled() {
        return status == EmailChangeStatus.CANCELLED;
    }

    public boolean isExpiredStatus() {
        return status == EmailChangeStatus.EXPIRED;
    }

    public void confirm(Instant now) {
        Objects.requireNonNull(now, "now must not be null");
        if (status != EmailChangeStatus.PENDING) {
            throw new IllegalStateException("Only pending requests can be confirmed");
        }
        this.confirmedAt = now;
        this.status = EmailChangeStatus.CONFIRMED;
    }

    public void cancel() {
        if (status != EmailChangeStatus.PENDING) {
            throw new IllegalStateException("Only pending requests can be cancelled");
        }
        this.status = EmailChangeStatus.CANCELLED;
    }

    public void expire() {
        if (status != EmailChangeStatus.PENDING) {
            throw new IllegalStateException("Only pending requests can be expired");
        }
        this.status = EmailChangeStatus.EXPIRED;
    }

    public void rotateToken(String newTokenHash) {
        if (!isPending()) {
            throw new IllegalStateException("Only pending requests can have token rotated");
        }
        this.tokenHash = Objects.requireNonNull(newTokenHash, "newTokenHash must not be null");
    }
}
