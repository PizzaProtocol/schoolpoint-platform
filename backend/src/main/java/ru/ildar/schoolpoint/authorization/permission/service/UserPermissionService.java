package ru.ildar.schoolpoint.authorization.permission.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditComparators;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.PermissionDelta;
import ru.ildar.schoolpoint.audit.model.PermissionSnapshot;
import ru.ildar.schoolpoint.authorization.permission.entity.UserPermissionAssignmentEntity;
import ru.ildar.schoolpoint.authorization.permission.repository.UserPermissionAssignmentRepository;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class UserPermissionService {

    private static final Logger log = LoggerFactory.getLogger(UserPermissionService.class);

    private final UserPermissionAssignmentRepository assignmentRepository;
    private final UserRepository userRepository;
    private final PermissionRepository permissionRepository;
    private final Audit audit;

    public UserPermissionService(UserPermissionAssignmentRepository assignmentRepository,
                                  UserRepository userRepository,
                                  PermissionRepository permissionRepository,
                                  Audit audit) {
        this.assignmentRepository = assignmentRepository;
        this.userRepository = userRepository;
        this.permissionRepository = permissionRepository;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public Set<String> getUserPermissionCodes(Long userId) {
        return assignmentRepository.findPermissionCodesByUserId(userId);
    }

    @Transactional(readOnly = true)
    public List<UserPermissionAssignmentEntity> getUserPermissions(Long userId) {
        return assignmentRepository.findByUserId(userId);
    }

    @Transactional
    public void assignPermission(Long userId, String permissionCode, Long grantedBy) {
        UserEntity user = loadActiveUser(userId);
        PermissionEntity permission = loadPermission(permissionCode);

        if (assignmentRepository.existsByUserIdAndPermissionId(userId, permission.getId())) {
            throw new BusinessException("Permission already assigned to user: " + permissionCode);
        }

        Set<String> beforeCodes = assignmentRepository.findPermissionCodesByUserId(userId);

        assignmentRepository.save(new UserPermissionAssignmentEntity(user, permission, grantedBy));

        Set<String> afterCodes = new HashSet<>(beforeCodes);
        afterCodes.add(permissionCode);

        logPermissionChange(AuditEventType.PERMISSION_ASSIGNED, userId, user.getUsername(),
                beforeCodes, afterCodes, Map.of(permission.getCode(), permission));

        incrementTokenVersion(userId);

        log.info("PERMISSION_ASSIGNED userId={} permissionCode={} grantedBy={}", userId, permissionCode, grantedBy);
    }

    @Transactional
    public void removePermission(Long userId, Long permissionId) {
        UserEntity user = loadActiveUser(userId);
        PermissionEntity permission = permissionRepository.findById(permissionId)
                .orElseThrow(() -> new NotFoundException("Permission not found: " + permissionId));

        Set<String> beforeCodes = assignmentRepository.findPermissionCodesByUserId(userId);

        if (!beforeCodes.contains(permission.getCode())) {
            throw new BusinessException("Permission not assigned to user: " + permission.getCode());
        }

        assignmentRepository.deleteByUserIdAndPermissionId(userId, permissionId);

        Set<String> afterCodes = new HashSet<>(beforeCodes);
        afterCodes.remove(permission.getCode());

        logPermissionChange(AuditEventType.PERMISSION_REMOVED, userId, user.getUsername(),
                beforeCodes, afterCodes, Map.of(permission.getCode(), permission));

        incrementTokenVersion(userId);

        log.info("PERMISSION_REMOVED userId={} permissionCode={}", userId, permission.getCode());
    }

    @Transactional
    public void replaceUserPermissions(Long userId, Set<String> desiredCodes, Long grantedBy) {
        UserEntity user = loadActiveUser(userId);

        Set<String> beforeCodes = assignmentRepository.findPermissionCodesByUserId(userId);

        Set<String> toRemove = new HashSet<>(beforeCodes);
        toRemove.removeAll(desiredCodes);

        Set<String> toAdd = new HashSet<>(desiredCodes);
        toAdd.removeAll(beforeCodes);

        Set<String> allCodes = new HashSet<>(beforeCodes);
        allCodes.addAll(desiredCodes);
        Map<String, PermissionEntity> permissionMap = loadPermissions(allCodes);

        applyDiff(user, permissionMap, toAdd, toRemove, grantedBy);

        logPermissionChange(AuditEventType.USER_PERMISSIONS_REPLACED, userId, user.getUsername(),
                beforeCodes, desiredCodes, permissionMap);

        incrementTokenVersion(userId);

        log.info("USER_PERMISSIONS_REPLACED userId={} added={} removed={}", userId, toAdd.size(), toRemove.size());
    }

    private UserEntity loadActiveUser(Long userId) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new NotFoundException("User not found: " + userId));

        if (user.getStatus() == UserStatus.DELETED) {
            throw new BusinessException("Cannot modify permissions for a deleted user");
        }

        return user;
    }

    private PermissionEntity loadPermission(String code) {
        return permissionRepository.findByCode(code)
                .orElseThrow(() -> new NotFoundException("Permission not found: " + code));
    }

    private Map<String, PermissionEntity> loadPermissions(Set<String> codes) {
        Map<String, PermissionEntity> map = permissionRepository.findByCodeIn(codes)
                .stream()
                .collect(Collectors.toMap(PermissionEntity::getCode, Function.identity(),
                        (a, b) -> {
                            throw new IllegalStateException("Duplicate permission code: " + a.getCode());
                        }));

        for (String code : codes) {
            if (!map.containsKey(code)) {
                throw new NotFoundException("Permission not found: " + code);
            }
        }

        return map;
    }

    private void applyDiff(UserEntity user, Map<String, PermissionEntity> permissionMap,
                           Set<String> toAdd, Set<String> toRemove, Long grantedBy) {
        if (!toRemove.isEmpty()) {
            Set<Long> idsToRemove = toRemove.stream()
                    .map(code -> {
                        PermissionEntity entity = permissionMap.get(code);
                        if (entity == null) {
                            log.warn("Permission metadata missing for audit snapshot: {}", code);
                            return null;
                        }
                        return entity.getId();
                    })
                    .filter(id -> id != null)
                    .collect(Collectors.toSet());

            if (!idsToRemove.isEmpty()) {
                assignmentRepository.deleteByUserIdAndPermissionIds(user.getId(), idsToRemove);
            }
        }

        for (String code : toAdd) {
            PermissionEntity perm = permissionMap.get(code);
            assignmentRepository.save(new UserPermissionAssignmentEntity(user, perm, grantedBy));
        }
    }

    private void logPermissionChange(AuditEventType eventType, Long userId, String username,
                                     Set<String> beforeCodes, Set<String> afterCodes,
                                     Map<String, PermissionEntity> knownEntities) {
        List<PermissionSnapshot> beforeSnapshots = toSnapshots(beforeCodes, knownEntities);
        List<PermissionSnapshot> afterSnapshots = toSnapshots(afterCodes, knownEntities);
        PermissionDelta delta = PermissionDelta.of(beforeSnapshots, afterSnapshots);

        audit.record()
            .custom(eventType, "USER", userId.toString(), username, delta)
            .commit();
    }

    private List<PermissionSnapshot> toSnapshots(Set<String> codes, Map<String, PermissionEntity> knownEntities) {
        if (codes == null || codes.isEmpty()) {
            return List.of();
        }

        Set<String> missing = new HashSet<>(codes);
        missing.removeAll(knownEntities.keySet());

        Map<String, PermissionEntity> loaded;
        if (!missing.isEmpty()) {
            loaded = permissionRepository.findByCodeIn(missing)
                    .stream()
                    .collect(Collectors.toMap(PermissionEntity::getCode, Function.identity(),
                            (a, b) -> a));
        } else {
            loaded = Map.of();
        }

        return codes.stream()
                .map(code -> {
                    PermissionEntity entity = knownEntities.getOrDefault(code, loaded.get(code));
                    if (entity == null) {
                        log.warn("Permission metadata missing for audit snapshot: {}", code);
                        return new PermissionSnapshot(null, code, null, null, null, false, null);
                    }
                    return new PermissionSnapshot(
                            entity.getId(),
                            entity.getCode(),
                            entity.getName(),
                            entity.getShortDescription(),
                            entity.getLongDescription(),
                            entity.isDeprecated(),
                            entity.getReplacementPermissionCode()
                    );
                })
                .sorted(AuditComparators.PERMISSION_BY_CODE)
                .toList();
    }

    private void incrementTokenVersion(Long userId) {
        int updated = userRepository.incrementTokenVersion(userId);
        if (updated != 1) {
            throw new IllegalStateException(
                    "incrementTokenVersion affected " + updated + " rows for userId=" + userId + ", expected exactly 1");
        }
    }
}
