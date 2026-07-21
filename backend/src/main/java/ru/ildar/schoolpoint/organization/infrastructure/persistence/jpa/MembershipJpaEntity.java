package ru.ildar.schoolpoint.organization.infrastructure.persistence.jpa;

import jakarta.persistence.*;
import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;
import ru.ildar.schoolpoint.organization.domain.model.MembershipStatus;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * JPA entity for Membership aggregate persistence.
 */
@Entity
@Table(
    name = "memberships",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_memberships_user_organization", columnNames = {"user_id", "organization_id"})
    }
)
public class MembershipJpaEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Version
    @Column(name = "version", nullable = false)
    private Long version;

    @Column(name = "user_id", nullable = false, updatable = false)
    private Long userId;

    @Column(name = "organization_id", nullable = false, updatable = false)
    private UUID organizationId;

    @Enumerated(EnumType.STRING)
    @Column(name = "role", nullable = false, length = 20, updatable = false)
    private MembershipRole role;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private MembershipStatus status;

    @Column(name = "joined_at", nullable = false, updatable = false)
    private Instant joinedAt;

    @Column(name = "role_changed_at")
    private Instant roleChangedAt;

    @Column(name = "role_changed_by_username", length = 30)
    private String roleChangedByUsername;

    @Column(name = "status_changed_at")
    private Instant statusChangedAt;

    @Column(name = "status_changed_by_username", length = 30)
    private String statusChangedByUsername;

    protected MembershipJpaEntity() {
    }

    public MembershipJpaEntity(UUID id, Long version, Long userId, UUID organizationId,
                                MembershipRole role, MembershipStatus status, Instant joinedAt,
                                Instant roleChangedAt, String roleChangedByUsername,
                                Instant statusChangedAt, String statusChangedByUsername) {
        this.id = Objects.requireNonNull(id, "id cannot be null");
        this.version = version; // version can be null before persistence
        this.userId = Objects.requireNonNull(userId, "userId cannot be null");
        this.organizationId = Objects.requireNonNull(organizationId, "organizationId cannot be null");
        this.role = Objects.requireNonNull(role, "role cannot be null");
        this.status = Objects.requireNonNull(status, "status cannot be null");
        this.joinedAt = Objects.requireNonNull(joinedAt, "joinedAt cannot be null");
        this.roleChangedAt = roleChangedAt;
        this.roleChangedByUsername = roleChangedByUsername;
        this.statusChangedAt = statusChangedAt;
        this.statusChangedByUsername = statusChangedByUsername;
    }

    public UUID getId() {
        return id;
    }

    public Long getVersion() {
        return version;
    }

    public Long getUserId() {
        return userId;
    }

    public UUID getOrganizationId() {
        return organizationId;
    }

    public MembershipRole getRole() {
        return role;
    }

    public MembershipStatus getStatus() {
        return status;
    }

    public Instant getJoinedAt() {
        return joinedAt;
    }

    public void setStatus(MembershipStatus status) {
        this.status = status;
    }

    public void setVersion(Long version) {
        this.version = version;
    }

    public Instant getRoleChangedAt() {
        return roleChangedAt;
    }

    public void setRoleChangedAt(Instant roleChangedAt) {
        this.roleChangedAt = roleChangedAt;
    }

    public String getRoleChangedByUsername() {
        return roleChangedByUsername;
    }

    public void setRoleChangedByUsername(String roleChangedByUsername) {
        this.roleChangedByUsername = roleChangedByUsername;
    }

    public Instant getStatusChangedAt() {
        return statusChangedAt;
    }

    public void setStatusChangedAt(Instant statusChangedAt) {
        this.statusChangedAt = statusChangedAt;
    }

    public String getStatusChangedByUsername() {
        return statusChangedByUsername;
    }

    public void setStatusChangedByUsername(String statusChangedByUsername) {
        this.statusChangedByUsername = statusChangedByUsername;
    }
}
