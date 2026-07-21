package ru.ildar.schoolpoint.delegation.entity;

import jakarta.persistence.*;
import lombok.*;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;

import java.time.Instant;
import java.util.Objects;

@Entity
@Table(name = "permission_delegation_rules",
    uniqueConstraints = @UniqueConstraint(name = "uk_pdr_role_permission", columnNames = {"source_role_id", "permission_id"}))
@Getter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DelegationRuleEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "source_role_id", nullable = false)
    private RoleEntity sourceRole;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "permission_id", nullable = false)
    private PermissionEntity permission;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = Instant.now();
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof DelegationRuleEntity that)) return false;
        return id != null && Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
