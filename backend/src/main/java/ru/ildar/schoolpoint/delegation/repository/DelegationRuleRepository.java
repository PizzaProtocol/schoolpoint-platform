package ru.ildar.schoolpoint.delegation.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.delegation.entity.DelegationRuleEntity;

import java.util.List;
import java.util.Optional;

public interface DelegationRuleRepository extends JpaRepository<DelegationRuleEntity, Long> {

    @Query("""
            select d
            from DelegationRuleEntity d
            join fetch d.sourceRole
            join fetch d.permission
            """)
    List<DelegationRuleEntity> findAllWithRoleAndPermission();

    @Query("""
            select d
            from DelegationRuleEntity d
            join fetch d.sourceRole
            join fetch d.permission
            where d.id = :id
            """)
    Optional<DelegationRuleEntity> findByIdWithRoleAndPermission(@Param("id") Long id);

    @Query("""
            select d.permission.id
            from DelegationRuleEntity d
            where d.sourceRole.code = :roleCode
            """)
    List<Long> findDelegablePermissionIdsByRoleCode(@Param("roleCode") RoleCode roleCode);

    @Query("""
            select count(d) > 0
            from DelegationRuleEntity d
            where d.sourceRole.code = :roleCode
              and d.permission.id = :permissionId
            """)
    boolean existsByRoleCodeAndPermissionId(
            @Param("roleCode") RoleCode roleCode,
            @Param("permissionId") Long permissionId);
}
