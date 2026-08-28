package ru.ildar.schoolpoint.authorization.security.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RolePermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RolePermissionId;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;

import java.util.List;
import java.util.Set;

public interface RolePermissionRepository extends JpaRepository<RolePermissionEntity, RolePermissionId> {

    List<RolePermissionEntity> findByRole_Id(Long roleId);

    @Query("""
            select rp.permission.id
            from RolePermissionEntity rp
            where rp.role.id = :roleId
            """)
    Set<Long> findPermissionIdsByRoleId(@Param("roleId") Long roleId);

    @Query("""
            select p.code
            from RolePermissionEntity rp
            join rp.permission p
            where rp.role.id = :roleId
            """)
    Set<String> findPermissionCodesByRoleId(@Param("roleId") Long roleId);

    @Query("""
            select p
            from RolePermissionEntity rp
            join rp.permission p
            where rp.role.id = :roleId
            order by p.category, p.code
            """)
    List<PermissionEntity> findPermissionsByRoleId(@Param("roleId") Long roleId);

    @Query("""
            select p.code
            from RolePermissionEntity rp
            join rp.permission p
            join rp.role r
            where r.code = :roleCode
            """)
    Set<String> findPermissionCodesByRoleCode(@Param("roleCode") RoleCode roleCode);

    @Query("""
            select p.code
            from RolePermissionEntity rp
            join rp.permission p
            join rp.role r
            where r.code = :roleCode
              and p.deprecated = false
            """)
    Set<String> findNonDeprecatedPermissionCodesByRoleCode(@Param("roleCode") RoleCode roleCode);

    @Query("""
            select p
            from RolePermissionEntity rp
            join rp.permission p
            join rp.role r
            where r.code = :roleCode
            order by p.category, p.code
            """)
    List<PermissionEntity> findPermissionsByRoleCode(@Param("roleCode") RoleCode roleCode);

    @Query("""
            select count(rp) > 0
            from RolePermissionEntity rp
            where rp.role.id = :roleId
              and rp.permission.id = :permissionId
            """)
    boolean existsPermissionInRole(
            @Param("roleId") Long roleId,
            @Param("permissionId") Long permissionId);

    @Transactional
    @Modifying
    @Query("""
            delete
            from RolePermissionEntity rp
            where rp.role.id = :roleId
              and rp.permission.id = :permissionId
            """)
    int deleteByRoleIdAndPermissionId(
            @Param("roleId") Long roleId,
            @Param("permissionId") Long permissionId);

    @Transactional
    @Modifying
    @Query("""
            delete
            from RolePermissionEntity rp
            where rp.role.id = :roleId
              and rp.permission.id in :permissionIds
            """)
    int deleteAllByRoleIdAndPermissionIdIn(
            @Param("roleId") Long roleId,
            @Param("permissionIds") Set<Long> permissionIds);

    @Transactional
    @Modifying
    @Query("""
            delete
            from RolePermissionEntity rp
            where rp.role.id = :roleId
            """)
    int deleteAllByRoleId(@Param("roleId") Long roleId);

    /**
     * Returns the role codes of all roles that grant the given permission code.
     *
     * <p>Used by authorization diagnostics to determine which roles
     * provide a specific permission when access is denied.
     */
    @Query("""
            select r.code
            from RolePermissionEntity rp
            join rp.role r
            join rp.permission p
            where p.code = :permissionCode
            """)
    List<RoleCode> findRoleCodesByPermissionCode(@Param("permissionCode") String permissionCode);
}
