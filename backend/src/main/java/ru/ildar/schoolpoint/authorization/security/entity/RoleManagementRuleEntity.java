package ru.ildar.schoolpoint.authorization.security.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.Objects;

@Entity
@Table(name = "role_management_rules")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RoleManagementRuleEntity {

    @EmbeddedId
    private RoleManagementRuleId id;

    @MapsId("managerRoleId")
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "manager_role_id")
    private RoleEntity managerRole;

    @MapsId("targetRoleId")
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "target_role_id")
    private RoleEntity targetRole;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = Instant.now();
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof RoleManagementRuleEntity that)) return false;
        return id != null && Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
