package ru.ildar.schoolpoint.bootstrap;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionCatalogService;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RolePermissionEntity;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.audit.annotation.AuditExempt;

import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@AuditExempt(reason = "Bootstrap — startup-only, single-use operation")
public class RolePermissionAssignmentService {

    private final PermissionCatalogService permissionCatalogService;
    private final RolePermissionRepository rolePermissionRepository;

    public RolePermissionAssignmentService(PermissionCatalogService permissionCatalogService,
                                           RolePermissionRepository rolePermissionRepository) {
        this.permissionCatalogService = permissionCatalogService;
        this.rolePermissionRepository = rolePermissionRepository;
    }

    @Transactional
    public void assignAllPermissions(RoleEntity role) {
        Objects.requireNonNull(role, "role must not be null");

        List<PermissionEntity> allActive = permissionCatalogService.findAllActive();

        if (allActive.isEmpty()) {
            throw new IllegalStateException(
                    "No active permissions found. Permission catalog must be initialized first.");
        }

        Set<Long> existingPermissionIds = rolePermissionRepository.findPermissionIdsByRoleId(role.getId());

        List<RolePermissionEntity> newAssignments = allActive.stream()
                .filter(p -> !existingPermissionIds.contains(p.getId()))
                .map(p -> new RolePermissionEntity(role, p))
                .toList();

        if (!newAssignments.isEmpty()) {
            rolePermissionRepository.saveAll(newAssignments);
        }

        log.info("Role [{}] | Active permissions: {} | Already assigned: {} | Newly assigned: {}",
                role.getCode(), allActive.size(), existingPermissionIds.size(), newAssignments.size());
    }
}
