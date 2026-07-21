package ru.ildar.schoolpoint.authorization.permission.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.util.Objects;

/**
 * Explicit permission assignment granted directly to a user.
 *
 * <p>Effective permissions for a user are calculated as:
 * <pre>
 *   role_permissions
 *   UNION
 *   user_permission_assignments
 * </pre>
 *
 * <p>Each row represents a single permission granted to a single user.
 * Rows are immutable after creation — permission changes are modelled
 * as delete + re-insert, not update. All data columns use
 * {@code updatable = false} to enforce this at the JPA level.
 *
 * <p>{@link #grantedBy} stores only the acting user ID.
 * Detailed change history is maintained separately in {@code audit_events}.
 *
 * <p>Duplicate assignments ({@code user_id + permission_id}) are prevented
 * by a database-level unique constraint and application-level check in
 * the service layer.
 */
@Entity
@Table(name = "user_permission_assignments",
       uniqueConstraints = @UniqueConstraint(
           columnNames = {"user_id", "permission_id"},
           name = "uk_user_permission"),
       indexes = {
           @Index(name = "idx_upa_user_id", columnList = "user_id"),
           @Index(name = "idx_upa_permission_id", columnList = "permission_id")
       })
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class UserPermissionAssignmentEntity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, updatable = false)
    private UserEntity user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "permission_id", nullable = false, updatable = false)
    private PermissionEntity permission;

    @Column(name = "granted_by", nullable = false, updatable = false)
    private Long grantedBy;

    public UserPermissionAssignmentEntity(UserEntity user, PermissionEntity permission, Long grantedBy) {
        this.user = Objects.requireNonNull(user, "user");
        this.permission = Objects.requireNonNull(permission, "permission");
        this.grantedBy = Objects.requireNonNull(grantedBy, "grantedBy");
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof UserPermissionAssignmentEntity that)) return false;
        return getId() != null && Objects.equals(getId(), that.getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
