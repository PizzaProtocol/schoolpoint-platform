package ru.ildar.schoolpoint.authorization.security.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.*;

import java.io.Serializable;
import java.util.Objects;

@Embeddable
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RoleManagementRuleId implements Serializable {

    @Column(name = "manager_role_id", nullable = false)
    private Long managerRoleId;

    @Column(name = "target_role_id", nullable = false)
    private Long targetRoleId;

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof RoleManagementRuleId that)) return false;
        return Objects.equals(managerRoleId, that.managerRoleId)
            && Objects.equals(targetRoleId, that.targetRoleId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(managerRoleId, targetRoleId);
    }
}
