package ru.ildar.schoolpoint.authorization.security.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.Instant;
import java.util.Objects;

/**
 * Immutable join entity linking a role to a permission.
 *
 * <p>Rows are never updated — permission changes are modelled as
 * delete + re-insert. Both FK columns and the timestamp are
 * {@code updatable = false}.
 */
@Entity
@Table(name = "role_permissions")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@EntityListeners(AuditingEntityListener.class)
public class RolePermissionEntity {

    @EmbeddedId
    private RolePermissionId id;

    @MapsId("roleId")
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "role_id", nullable = false, updatable = false)
    private RoleEntity role;

    @MapsId("permissionId")
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "permission_id", nullable = false, updatable = false)
    private PermissionEntity permission;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public RolePermissionEntity(RoleEntity role, PermissionEntity permission) {
        this.role = Objects.requireNonNull(role, "role");
        this.permission = Objects.requireNonNull(permission, "permission");
        Long roleId = Objects.requireNonNull(role.getId(), "role.id must not be null");
        Long permissionId = Objects.requireNonNull(permission.getId(), "permission.id must not be null");
        this.id = new RolePermissionId(roleId, permissionId);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof RolePermissionEntity that)) return false;
        return id != null && Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
