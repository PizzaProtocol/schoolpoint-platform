package ru.ildar.schoolpoint.authorization.security.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.RoleAssignmentDelta;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.i18n.service.TranslationService;
import ru.ildar.schoolpoint.roleassignment.dto.RoleAssignmentResponse;
import ru.ildar.schoolpoint.roleassignment.dto.RoleDetailsResponse;
import ru.ildar.schoolpoint.roleassignment.dto.RoleSummaryResponse;
import ru.ildar.schoolpoint.roleassignment.dto.UserSearchResponse;
import ru.ildar.schoolpoint.roleassignment.mapper.RoleResponseMapper;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.service.AdministratorIntegrityService;

import java.util.EnumSet;
import java.util.List;
import java.util.Set;

@Service
public class RoleAssignmentService {

    private static final Logger log = LoggerFactory.getLogger(RoleAssignmentService.class);

    private static final String SYSTEM_ADMIN_MANAGEMENT_ERROR =
        "ROLE_ASSIGN permission is required to manage the SYSTEM_ADMIN role";

    private static final Set<RoleCode> ASSIGNABLE_ROLES = EnumSet.of(
        RoleCode.SYSTEM_ADMIN,
        RoleCode.ADMINISTRATOR,
        RoleCode.CONTENT_MANAGER,
        RoleCode.TEACHER,
        RoleCode.STUDENT,
        RoleCode.PARENT
    );

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final RolePermissionRepository rolePermissionRepository;
    private final Audit audit;
    private final AdministratorIntegrityService administratorIntegrityService;
    private final PermissionResolver permissionResolver;
    private final TranslationService translationService;
    private final RoleResponseMapper roleResponseMapper;

    public RoleAssignmentService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            RolePermissionRepository rolePermissionRepository,
            Audit audit,
            AdministratorIntegrityService administratorIntegrityService,
            PermissionResolver permissionResolver,
            TranslationService translationService,
            RoleResponseMapper roleResponseMapper) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.rolePermissionRepository = rolePermissionRepository;
        this.audit = audit;
        this.administratorIntegrityService = administratorIntegrityService;
        this.permissionResolver = permissionResolver;
        this.translationService = translationService;
        this.roleResponseMapper = roleResponseMapper;
    }

    public void assignSystemAdmin(UserEntity user) {
        roleRepository.findByCode(RoleCode.SYSTEM_ADMIN)
                .ifPresentOrElse(user::setRole, () -> {
                    throw new IllegalStateException(
                            "SYSTEM_ADMIN role is missing from the `roles` table. "
                                    + "Flyway migration must have run before bootstrap.");
                });
    }

    @Transactional(readOnly = true)
    public Page<UserSearchResponse> searchUsers(String query, Pageable pageable) {
        if (query == null || query.isBlank()) {
            return userRepository.findAllAssignableUsers(pageable)
                .map(this::toUserSearchResponse);
        }

        String sanitized = sanitizeLikeInput(query.trim());
        try {
            Long exactId = Long.parseLong(sanitized);
            return userRepository.searchForRoleAssignmentById(exactId, pageable)
                .map(this::toUserSearchResponse);
        } catch (NumberFormatException e) {
            String searchPattern = "%" + sanitized.toLowerCase() + "%";
            return userRepository.searchForRoleAssignmentByText(searchPattern, pageable)
                .map(this::toUserSearchResponse);
        }
    }

    @Transactional(readOnly = true)
    public RoleAssignmentResponse getRoleAssignment(Long userId) {
        UserEntity user = userRepository.findByIdWithRole(userId)
            .orElseThrow(() -> new NotFoundException("User not found: " + userId));

        RoleEntity currentRoleEntity = user.getRole();
        RoleCode currentRoleCode = currentRoleEntity.getCode();

        RoleSummaryResponse currentRole = roleResponseMapper.toSummary(currentRoleEntity);

        List<RoleEntity> availableRoleEntities = roleRepository.findByCodeIn(ASSIGNABLE_ROLES)
            .stream()
            .filter(role -> role.getCode() != currentRoleCode)
            .toList();

        List<RoleSummaryResponse> availableRoles = roleResponseMapper.toSummaryList(availableRoleEntities);

        return new RoleAssignmentResponse(
            new RoleAssignmentResponse.UserInfo(
                user.getId(),
                user.getDisplayName(),
                user.getEmail(),
                translationService.translate(user.getStatus().getTranslationKey())
            ),
            currentRole,
            availableRoles
        );
    }

    @Transactional
    public void assignRole(Long userId, RoleCode roleCode, Long actorId, String actorUsername) {
        validateActor(actorId, userId);

        UserEntity user = userRepository.findByIdWithRole(userId)
            .orElseThrow(() -> new NotFoundException("User not found: " + userId));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new BusinessException("Cannot change role for a non-active user");
        }

        RoleEntity targetRole = roleRepository.findByCode(roleCode)
            .orElseThrow(() -> new NotFoundException("Role not found: " + roleCode));

        if (!ASSIGNABLE_ROLES.contains(targetRole.getCode())) {
            throw new BusinessException("Role cannot be assigned through Role Assignment module");
        }

        RoleEntity currentRole = user.getRole();

        if (currentRole.getCode() == targetRole.getCode()) {
            throw new BusinessException("Role is already assigned to user");
        }

        if (targetRole.getCode() == RoleCode.SYSTEM_ADMIN) {
            ensureCanManageSystemAdminRole();
        }

        RoleCode previousRoleCode = currentRole.getCode();

        administratorIntegrityService.ensureSystemAdminRoleChangeAllowed(user, targetRole.getCode());

        user.setRole(targetRole);

        audit.record()
            .custom(AuditEventType.ROLE_ASSIGNED, "USER", userId.toString(), user.getUsername(),
                    RoleAssignmentDelta.of(previousRoleCode.name(), targetRole.getCode().name()))
            .commit();

        int updated = userRepository.incrementTokenVersion(userId);
        if (updated != 1) {
            throw new IllegalStateException(
                "incrementTokenVersion affected " + updated + " rows for userId=" + userId + ", expected exactly 1");
        }

        log.info("ROLE_ASSIGNED actorId={} targetUserId={} roleCode={}",
            actorId, userId, targetRole.getCode());
    }

    @Transactional
    public void removeRole(Long userId, RoleCode roleCode, Long actorId, String actorUsername) {
        validateActor(actorId, userId);

        UserEntity user = userRepository.findByIdWithRole(userId)
            .orElseThrow(() -> new NotFoundException("User not found: " + userId));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new BusinessException("Cannot change role for a non-active user");
        }

        RoleEntity currentRole = user.getRole();

        if (currentRole.getCode() != roleCode) {
            throw new BusinessException("Role is not assigned to user");
        }

        RoleCode removedRoleCode = currentRole.getCode();

        if (removedRoleCode == RoleCode.STUDENT) {
            throw new BusinessException("Default STUDENT role cannot be removed");
        }

        if (removedRoleCode == RoleCode.SYSTEM_ADMIN) {
            ensureCanManageSystemAdminRole();
            administratorIntegrityService.ensureSystemAdminCanBeDeleted(user);
        }

        RoleEntity studentRole = roleRepository.findByCode(RoleCode.STUDENT)
            .orElseThrow(() -> new IllegalStateException(
                "STUDENT role is missing from the roles table. Flyway seed data must have run."));

        user.setRole(studentRole);

        audit.record()
            .custom(AuditEventType.ROLE_REMOVED, "USER", userId.toString(), user.getUsername(),
                    RoleAssignmentDelta.of(removedRoleCode.name(), studentRole.getCode().name()))
            .commit();

        int updated = userRepository.incrementTokenVersion(userId);
        if (updated != 1) {
            throw new IllegalStateException(
                "incrementTokenVersion affected " + updated + " rows for userId=" + userId + ", expected exactly 1");
        }

        log.info("ROLE_REMOVED actorId={} targetUserId={} previousRoleCode={}",
            actorId, userId, removedRoleCode);
    }

    @Transactional(readOnly = true)
    public RoleDetailsResponse getRoleDetails(RoleCode roleCode) {
        RoleEntity role = roleRepository.findByCode(roleCode)
            .orElseThrow(() -> new NotFoundException("Role not found: " + roleCode));

        Set<String> permissionCodes = rolePermissionRepository.findNonDeprecatedPermissionCodesByRoleCode(roleCode);

        return roleResponseMapper.toDetails(role, permissionCodes.stream().sorted().toList());
    }

    private void ensureCanManageSystemAdminRole() {
        if (!permissionResolver.hasPermission(PermissionCode.ROLE_ASSIGN)) {
            throw new BusinessException(SYSTEM_ADMIN_MANAGEMENT_ERROR);
        }
    }

    private static String sanitizeLikeInput(String input) {
        return input
            .replace("!", "!!")
            .replace("%", "!%")
            .replace("_", "!_");
    }

    private static void validateActor(Long actorId, Long targetUserId) {
        if (actorId == null) {
            throw new BusinessException("Actor must be authenticated");
        }
        if (actorId.equals(targetUserId)) {
            throw new BusinessException("Cannot change your own role");
        }
    }

    private UserSearchResponse toUserSearchResponse(UserEntity user) {
        return new UserSearchResponse(
            user.getId(),
            user.getEmail(),
            user.getDisplayName(),
            translationService.translate(user.getStatus().getTranslationKey())
        );
    }
}
