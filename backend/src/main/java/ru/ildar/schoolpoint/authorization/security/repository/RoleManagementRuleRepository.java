package ru.ildar.schoolpoint.authorization.security.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.authorization.security.entity.RoleManagementRuleEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleManagementRuleId;

public interface RoleManagementRuleRepository extends JpaRepository<RoleManagementRuleEntity, RoleManagementRuleId> {

    boolean existsByManagerRole_IdAndTargetRole_Id(Long managerRoleId, Long targetRoleId);
}
