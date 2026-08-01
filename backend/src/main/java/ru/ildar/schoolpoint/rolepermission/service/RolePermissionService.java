package ru.ildar.schoolpoint.rolepermission.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.RolePermissionDelta;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RolePermissionEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.config.SecurityProperties;
import ru.ildar.schoolpoint.authorization.permission.dto.PermissionResponse;
import ru.ildar.schoolpoint.i18n.service.TranslationService;
import ru.ildar.schoolpoint.rolepermission.dto.RolePermissionsResponse;
import ru.ildar.schoolpoint.rolepermission.dto.RolePermissionsSnapshotResponse;
import ru.ildar.schoolpoint.authorization.permission.mapper.PermissionResponseMapper;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class RolePermissionService {

    private static final Logger log = LoggerFactory.getLogger(RolePermissionService.class);

    private static final Comparator<PermissionResponse> PERMISSION_COMPARATOR =
            Comparator.comparing(PermissionResponse::category)
                    .thenComparing(PermissionResponse::code);

    @PersistenceContext
    private EntityManager entityManager;

    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final RolePermissionRepository rolePermissionRepository;
    private final Audit audit;
    private final PermissionResponseMapper permissionResponseMapper;
    private final UserRepository userRepository;
    private final SecurityProperties securityProperties;
    private final TranslationService translationService;

    public RolePermissionService(
            RoleRepository roleRepository,
            PermissionRepository permissionRepository,
            RolePermissionRepository rolePermissionRepository,
            Audit audit,
            PermissionResponseMapper permissionResponseMapper,
            UserRepository userRepository,
            SecurityProperties securityProperties,
            TranslationService translationService) {
        this.roleRepository = roleRepository;
        this.permissionRepository = permissionRepository;
        this.rolePermissionRepository = rolePermissionRepository;
        this.audit = audit;
        this.permissionResponseMapper = permissionResponseMapper;
        this.userRepository = userRepository;
        this.securityProperties = securityProperties;
        this.translationService = translationService;
    }

    @Transactional(readOnly = true)
    public RolePermissionsResponse getRolePermissions(RoleCode roleCode) {
        RoleEntity role = roleRepository.findByCode(roleCode)
                .orElseThrow(() -> new NotFoundException("Role not found: " + roleCode));

        String displayName = translationService.translate(role.getNameKey());
        String description = translationService.translate(role.getDescriptionKey());

        List<PermissionEntity> allPermissions = permissionRepository.findByActiveTrue();
        List<PermissionResponse> translated = permissionResponseMapper.toResponseList(allPermissions);

        List<PermissionResponse> nonDeprecated = translated.stream()
                .filter(p -> !p.deprecated())
                .toList();

        if (roleCode == RoleCode.SYSTEM_ADMIN) {
            List<PermissionResponse> sorted = nonDeprecated.stream()
                    .sorted(PERMISSION_COMPARATOR)
                    .toList();
            return new RolePermissionsResponse(
                    role.getId(), roleCode.name(), displayName, description, sorted, List.of());
        }

        Set<Long> assignedIds = rolePermissionRepository.findPermissionIdsByRoleId(role.getId());

        List<PermissionResponse> assigned = nonDeprecated.stream()
                .filter(p -> assignedIds.contains(p.id()))
                .sorted(PERMISSION_COMPARATOR)
                .toList();

        List<PermissionResponse> available = nonDeprecated.stream()
                .filter(p -> !assignedIds.contains(p.id()))
                .sorted(PERMISSION_COMPARATOR)
                .toList();

        return new RolePermissionsResponse(
                role.getId(), roleCode.name(), displayName, description, assigned, available);
    }

    @Transactional(readOnly = true)
    public RolePermissionsSnapshotResponse getRolePermissionsSnapshot(Long roleId) {
        RoleEntity role = roleRepository.findById(roleId)
                .orElseThrow(() -> new NotFoundException("Role not found: " + roleId));

        String displayName = translationService.translate(role.getNameKey());
        String description = translationService.translate(role.getDescriptionKey());

        List<PermissionResponse> entries;
        if (role.getCode() == RoleCode.SYSTEM_ADMIN) {
            List<PermissionEntity> all = permissionRepository.findByActiveTrue();
            entries = permissionResponseMapper.toResponseList(all).stream()
                    .filter(p -> !p.deprecated())
                    .sorted(PERMISSION_COMPARATOR)
                    .toList();
        } else {
            List<PermissionEntity> assigned =
                    rolePermissionRepository.findPermissionsByRoleId(roleId);
            entries = permissionResponseMapper.toResponseList(assigned).stream()
                    .filter(p -> !p.deprecated())
                    .sorted(PERMISSION_COMPARATOR)
                    .toList();
        }
        return new RolePermissionsSnapshotResponse(
                role.getId(), role.getCode().name(), displayName, description, entries);
    }

    @Transactional
    public RolePermissionsSnapshotResponse replaceRolePermissions(
            Long roleId,
            Set<Long> permissionIds,
            Long actorId,
            String actorUsername,
            List<String> actorRoles) {

        validateActor(actorId);

        boolean isSystemAdmin = actorRoles != null && actorRoles.contains(RoleCode.SYSTEM_ADMIN.name());

        RoleEntity role = roleRepository.findById(roleId)
                .orElseThrow(() -> new NotFoundException("Role not found: " + roleId));

        if (role.getCode() == RoleCode.SYSTEM_ADMIN && !isSystemAdmin) {
            throw new BusinessException("Only SYSTEM_ADMIN can modify SYSTEM_ADMIN role permissions");
        }

        entityManager.lock(role, LockModeType.OPTIMISTIC_FORCE_INCREMENT);

        Set<Long> desired = permissionIds == null ? Set.of() : new HashSet<>(permissionIds);

        List<PermissionEntity> resolved = desired.isEmpty()
                ? List.of()
                : permissionRepository.findAllById(desired);

        if (resolved.size() != desired.size()) {
            Set<Long> foundIds = new HashSet<>();
            for (PermissionEntity p : resolved) {
                foundIds.add(p.getId());
            }
            Set<Long> missing = new HashSet<>(desired);
            missing.removeAll(foundIds);
            throw new NotFoundException("Permission(s) not found: " + missing);
        }

        for (PermissionEntity p : resolved) {
            if (!p.isActive()) {
                throw new BusinessException("Inactive permission cannot be assigned: " + p.getCode());
            }
            if (!p.isAssignable() && !isSystemAdmin) {
                throw new BusinessException(
                        "Non-assignable permission cannot be assigned to a role: " + p.getCode());
            }
            if (p.isDeprecated()) {
                throw new BusinessException(
                        "Deprecated permission cannot be assigned to a role: " + p.getCode());
            }
        }

        Set<Long> current = rolePermissionRepository.findPermissionIdsByRoleId(roleId);

        Set<Long> toRemove = new HashSet<>(current);
        toRemove.removeAll(desired);

        Set<Long> toAdd = new HashSet<>(desired);
        toAdd.removeAll(current);

        if (!toRemove.isEmpty()) {
            for (Long pid : toRemove) {
                rolePermissionRepository.deleteByRoleIdAndPermissionId(roleId, pid);
            }
        }

        if (!toAdd.isEmpty()) {
            MapById permissionsById = indexById(resolved);
            for (Long pid : toAdd) {
                PermissionEntity permission = permissionsById.lookup(pid);
                rolePermissionRepository.save(new RolePermissionEntity(role, permission));
            }
        }

        Set<String> addedCodes = toCodeSet(toAdd, resolved);
        List<PermissionEntity> currentPerms = current.isEmpty()
                ? List.of()
                : permissionRepository.findAllById(current);
        Set<String> removedCodes = toCodeSet(toRemove, currentPerms);

        RolePermissionDelta delta = RolePermissionDelta.of(addedCodes, removedCodes, desired.size());
        audit.record()
            .custom(AuditEventType.ROLE_PERMISSIONS_REPLACED, "ROLE", roleId.toString(), role.getCode().name(), delta)
            .by(actorId, actorUsername, null, actorRoles)
            .commit();

        invalidateTokensByRoleId(roleId);

        log.info("ROLE_PERMISSIONS_REPLACED actorId={} roleId={} roleCode={} added={} removed={} total={}",
                actorId, roleId, role.getCode(), toAdd.size(), toRemove.size(), desired.size());

        return getRolePermissionsSnapshot(roleId);
    }

    private void invalidateTokensByRoleId(Long roleId) {
        long userCount = userRepository.countByRoleId(roleId);

        if (userCount == 0) {
            return;
        }

        if (userCount <= securityProperties.batchInvalidationThreshold()) {
            int updated = userRepository.invalidateTokensByRoleId(roleId);
            log.info("INVALIDATED_TOKENS roleId={} count={}", roleId, updated);
        } else {
            log.warn("TOKEN_INVALIDATION_SKIPPED roleId={} userCount={} threshold={}",
                roleId, userCount, securityProperties.batchInvalidationThreshold());
        }
    }

    private static Set<String> toCodeSet(Collection<Long> ids, List<PermissionEntity> perms) {
        if (ids == null || ids.isEmpty()) {
            return Collections.emptySet();
        }
        Map<Long, String> idToCode = new HashMap<>();
        for (PermissionEntity p : perms) {
            idToCode.put(p.getId(), p.getCode());
        }
        Set<String> codes = new HashSet<>();
        for (Long id : ids) {
            String code = idToCode.get(id);
            if (code != null) {
                codes.add(code);
            }
        }
        return codes;
    }

    private static void validateActor(Long actorId) {
        if (actorId == null) {
            throw new BusinessException("Actor must be authenticated");
        }
    }

    private static MapById indexById(List<PermissionEntity> entities) {
        Map<Long, PermissionEntity> map = new HashMap<>();
        for (PermissionEntity p : entities) {
            map.put(p.getId(), p);
        }
        return id -> map.get(id);
    }

    @FunctionalInterface
    private interface MapById {
        PermissionEntity lookup(Long id);
    }
}
