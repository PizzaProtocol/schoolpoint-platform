package ru.ildar.schoolpoint.delegation.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.Instant;
import java.util.Objects;

/**
 * Represents a temporary permission grant within SchoolPoint's delegation framework.
 *
 * <p>A grant starts active and may transition to revoked (MANUAL) or expired (EXPIRED).
 * Once revoked or expired, the grant becomes permanently inactive.
 *
 * <p>Revocation reason values:
 * <ul>
 *   <li>{@code null} — grant is active</li>
 *   <li>{@code "MANUAL"} — revoked by an administrator via {@link #revoke}</li>
 *   <li>{@code "EXPIRED"} — deactivated by the scheduled cleanup job</li>
 * </ul>
 *
 * <p>Domain invariants:
 * <ul>
 *   <li>Active: revokedAt=null, revokedByUserId=null, revokedReason=null</li>
 *   <li>MANUAL revoke: revokedAt!=null, revokedByUserId!=null, revokedReason="MANUAL"</li>
 *   <li>EXPIRED: revokedAt!=null, revokedByUserId=null, revokedReason="EXPIRED"</li>
 *   <li>expiresAt must be strictly after grantedAt</li>
 *   <li>reason must not exceed 500 characters</li>
 *   <li>Each grant may be revoked at most once</li>
 * </ul>
 */
@Entity
@Table(name = "permission_grants")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class PermissionGrantEntity {

    public static final String REVOKED_REASON_MANUAL = "MANUAL";
    public static final String REVOKED_REASON_EXPIRED = "EXPIRED";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private UserEntity user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "permission_id", nullable = false)
    private PermissionEntity permission;

    @Column(name = "granted_by_user_id")
    private Long grantedByUserId;

    @NotBlank(message = "grantedByUsername must not be blank")
    @Size(max = 255, message = "grantedByUsername must not exceed 255 characters")
    @Column(name = "granted_by_username", nullable = false, length = 255)
    private String grantedByUsername;

    @NotBlank(message = "grantedByRole must not be blank")
    @Size(max = 50, message = "grantedByRole must not exceed 50 characters")
    @Column(name = "granted_by_role", nullable = false, length = 50)
    private String grantedByRole;

    @Column(name = "granted_at", nullable = false, updatable = false)
    private Instant grantedAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Size(max = 500, message = "reason must not exceed 500 characters")
    @Column(length = 500)
    private String reason;

    @Column(nullable = false)
    private boolean active;

    @Column(name = "revoked_at")
    private Instant revokedAt;

    @Column(name = "revoked_by_user_id")
    private Long revokedByUserId;

    @Column(name = "revoked_reason", length = 50)
    private String revokedReason;

    /**
     * Creates a new active permission grant.
     *
     * @throws NullPointerException  if required parameters are null
     * @throws IllegalStateException if any domain invariant is violated
     */
    public static PermissionGrantEntity create(
            UserEntity user, PermissionEntity permission,
            Long grantedByUserId, String grantedByUsername, String grantedByRole,
            Instant grantedAt, Instant expiresAt, String reason) {
        Objects.requireNonNull(user, "user must not be null");
        Objects.requireNonNull(permission, "permission must not be null");
        Objects.requireNonNull(grantedByUsername, "grantedByUsername must not be null");
        Objects.requireNonNull(grantedByRole, "grantedByRole must not be null");
        Objects.requireNonNull(grantedAt, "grantedAt must not be null");
        Objects.requireNonNull(expiresAt, "expiresAt must not be null");

        PermissionGrantEntity entity = new PermissionGrantEntity();
        entity.user = user;
        entity.permission = permission;
        entity.grantedByUserId = grantedByUserId;
        entity.grantedByUsername = grantedByUsername;
        entity.grantedByRole = grantedByRole;
        entity.grantedAt = grantedAt;
        entity.expiresAt = expiresAt;
        entity.reason = reason;
        entity.active = true;
        entity.validateState();
        return entity;
    }

    public boolean isExpired(Instant now) {
        Objects.requireNonNull(now, "now must not be null");
        return !expiresAt.isAfter(now);
    }

    /**
     * Revokes this grant manually by an administrator.
     *
     * @param revokedByUserId the administrator's user ID (must not be null)
     * @param revokedAt       the revocation timestamp (must not be null)
     * @throws NullPointerException  if either parameter is null
     * @throws IllegalStateException if the grant is already inactive
     */
    public void revoke(Long revokedByUserId, Instant revokedAt) {
        Objects.requireNonNull(revokedByUserId, "revokedByUserId must not be null");
        Objects.requireNonNull(revokedAt, "revokedAt must not be null");
        assertActive();
        if (revokedAt.isBefore(grantedAt)) {
            throw new IllegalArgumentException("revokedAt must not be before grantedAt");
        }
        this.active = false;
        this.revokedAt = revokedAt;
        this.revokedByUserId = revokedByUserId;
        this.revokedReason = REVOKED_REASON_MANUAL;
        validateState();
    }

    /**
     * Marks this grant as expired by the system scheduler.
     * Sets revokedReason=EXPIRED and leaves revokedByUserId as null.
     *
     * @param expiredAt the expiration timestamp (must not be null)
     * @throws NullPointerException  if expiredAt is null
     * @throws IllegalStateException if the grant is already inactive
     */
    public void expire(Instant expiredAt) {
        Objects.requireNonNull(expiredAt, "expiredAt must not be null");
        assertActive();
        if (expiredAt.isBefore(grantedAt)) {
            throw new IllegalArgumentException("expiredAt must not be before grantedAt");
        }
        this.active = false;
        this.revokedAt = expiredAt;
        this.revokedByUserId = null;
        this.revokedReason = REVOKED_REASON_EXPIRED;
        validateState();
    }

    private void assertActive() {
        if (!active) {
            throw new IllegalStateException("Grant is already inactive");
        }
    }

    @PrePersist
    @PreUpdate
    private void validateState() {
        Objects.requireNonNull(user, "user must not be null");
        Objects.requireNonNull(permission, "permission must not be null");
        Objects.requireNonNull(grantedAt, "grantedAt must not be null");
        Objects.requireNonNull(expiresAt, "expiresAt must not be null");
        Objects.requireNonNull(grantedByUsername, "grantedByUsername must not be null");
        Objects.requireNonNull(grantedByRole, "grantedByRole must not be null");

        if (grantedByUsername.isBlank() || grantedByUsername.length() > 255) {
            throw new IllegalStateException("grantedByUsername is invalid");
        }
        if (grantedByRole.isBlank() || grantedByRole.length() > 50) {
            throw new IllegalStateException("grantedByRole is invalid");
        }
        if (reason != null && reason.length() > 500) {
            throw new IllegalStateException("reason must not exceed 500 characters");
        }
        if (!expiresAt.isAfter(grantedAt)) {
            throw new IllegalStateException("expiresAt must be strictly after grantedAt");
        }

        if (active) {
            if (revokedAt != null || revokedByUserId != null || revokedReason != null) {
                throw new IllegalStateException("Active grant must not have revocation data");
            }
        } else if (REVOKED_REASON_MANUAL.equals(revokedReason)) {
            if (revokedAt == null || revokedByUserId == null) {
                throw new IllegalStateException("MANUAL revoke requires revokedAt and revokedByUserId");
            }
        } else if (REVOKED_REASON_EXPIRED.equals(revokedReason)) {
            if (revokedAt == null || revokedByUserId != null) {
                throw new IllegalStateException("EXPIRED revoke requires revokedAt and null revokedByUserId");
            }
        } else {
            throw new IllegalStateException("Unknown revokedReason: " + revokedReason);
        }
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof PermissionGrantEntity that)) return false;
        return id != null && Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
