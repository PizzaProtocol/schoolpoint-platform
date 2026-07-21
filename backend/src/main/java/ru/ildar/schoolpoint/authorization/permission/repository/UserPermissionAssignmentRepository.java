package ru.ildar.schoolpoint.authorization.permission.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.permission.entity.UserPermissionAssignmentEntity;

import java.util.List;
import java.util.Optional;
import java.util.Set;

public interface UserPermissionAssignmentRepository
        extends JpaRepository<UserPermissionAssignmentEntity, Long> {

    List<UserPermissionAssignmentEntity> findByUserId(Long userId);

    Optional<UserPermissionAssignmentEntity> findByUserIdAndPermissionId(Long userId, Long permissionId);

    boolean existsByUserIdAndPermissionId(Long userId, Long permissionId);

    @Modifying
    @Transactional
    @Query("delete from UserPermissionAssignmentEntity a where a.user.id = :userId and a.permission.id = :permissionId")
    void deleteByUserIdAndPermissionId(@Param("userId") Long userId, @Param("permissionId") Long permissionId);

    @Query("SELECT p.code FROM UserPermissionAssignmentEntity a JOIN a.permission p WHERE a.user.id = :userId")
    Set<String> findPermissionCodesByUserId(@Param("userId") Long userId);

    @Modifying
    @Transactional
    @Query("delete from UserPermissionAssignmentEntity a where a.user.id = :userId and a.permission.id in :permissionIds")
    int deleteByUserIdAndPermissionIds(@Param("userId") Long userId, @Param("permissionIds") Set<Long> permissionIds);

    @Query("SELECT p FROM PermissionEntity p WHERE p.code IN :codes")
    List<ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity> findPermissionsByCodes(
            @Param("codes") Set<String> codes);
}
