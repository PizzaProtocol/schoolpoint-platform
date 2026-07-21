package ru.ildar.schoolpoint.admin.service;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.admin.dto.StaffDetailsResponse;
import ru.ildar.schoolpoint.admin.dto.StaffStatsResponse;
import ru.ildar.schoolpoint.authorization.security.model.AdministrativeRoles;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.service.RoleAssignmentService;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.user.dto.response.UserListItemResponse;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Instant;
import java.util.List;

@Service
@Slf4j
public class StaffService {

    private final UserRepository userRepository;
    private final RoleAssignmentService roleAssignmentService;

    private static final List<RoleCode> STAFF_ROLES = AdministrativeRoles.ALL;

    public StaffService(UserRepository userRepository,
                        RoleAssignmentService roleAssignmentService) {
        this.userRepository = userRepository;
        this.roleAssignmentService = roleAssignmentService;
    }

    @Transactional(readOnly = true)
    public Page<UserListItemResponse> getStaff(String search, String status, Pageable pageable) {
        UserStatus statusFilter = parseStatus(status);
        String searchPattern = search != null ? "%" + search.toLowerCase() + "%" : null;
        Page<UserEntity> page = userRepository.findUsersByRoles(
            STAFF_ROLES, searchPattern, statusFilter, pageable);
        return page.map(this::toListItem);
    }

    @Transactional(readOnly = true)
    public StaffStatsResponse getStats() {
        long total = userRepository.countUsersByRoleCodes(STAFF_ROLES, UserStatus.DELETED);
        long active = userRepository.countByRoleCodeAndStatus(RoleCode.SYSTEM_ADMIN, UserStatus.ACTIVE)
            + userRepository.countByRoleCodeAndStatus(RoleCode.ADMINISTRATOR, UserStatus.ACTIVE)
            + userRepository.countByRoleCodeAndStatus(RoleCode.CONTENT_MANAGER, UserStatus.ACTIVE);
        long blocked = userRepository.countByRoleCodeAndStatus(RoleCode.SYSTEM_ADMIN, UserStatus.BLOCKED)
            + userRepository.countByRoleCodeAndStatus(RoleCode.ADMINISTRATOR, UserStatus.BLOCKED)
            + userRepository.countByRoleCodeAndStatus(RoleCode.CONTENT_MANAGER, UserStatus.BLOCKED);

        Instant thirtyDaysAgo = Instant.now().minus(java.time.Duration.ofDays(30));
        long assignedLast30Days = userRepository.countCreatedSinceByRoles(STAFF_ROLES, thirtyDaysAgo);

        long systemAdmins = userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED);
        long administrators = userRepository.countByRoleCodeAndStatusNot(RoleCode.ADMINISTRATOR, UserStatus.DELETED);
        long contentManagers = userRepository.countByRoleCodeAndStatusNot(RoleCode.CONTENT_MANAGER, UserStatus.DELETED);
        long passwordResetRequired = userRepository.countPasswordResetRequired(STAFF_ROLES);

        log.info("totalStaff={} activeStaff={} blockedStaff={} assignedLast30Days={} systemAdmins={} administrators={} contentManagers={} passwordResetRequired={}",
            total, active, blocked, assignedLast30Days, systemAdmins, administrators, contentManagers, passwordResetRequired);
        return new StaffStatsResponse(total, active, blocked, assignedLast30Days,
            systemAdmins, administrators, contentManagers, passwordResetRequired);
    }

    @Transactional(readOnly = true)
    public StaffDetailsResponse getStaffMember(Long userId) {
        UserEntity user = userRepository.findByIdWithRole(userId)
            .orElseThrow(() -> new ru.ildar.schoolpoint.common.exception.NotFoundException("User not found: " + userId));
        return new StaffDetailsResponse(
            user.getId(),
            user.getUsername(),
            user.getDisplayName(),
            user.getEmail(),
            user.getRole().getCode(),
            user.getStatus(),
            user.isMustChangePassword(),
            user.getPasswordChangedAt(),
            user.getLastLoginAt()
        );
    }

    @Transactional
    public void assignStaffRole(Long userId, RoleCode roleCode, Long actorId, String actorUsername) {
        if (!STAFF_ROLES.contains(roleCode)) {
            throw new BusinessException(
                "Only platform staff roles can be assigned through Staff Management: " + STAFF_ROLES);
        }
        roleAssignmentService.assignRole(userId, roleCode, actorId, actorUsername);
    }

    private static UserStatus parseStatus(String status) {
        if (status == null || status.isBlank()) return null;
        try {
            return UserStatus.valueOf(status.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private UserListItemResponse toListItem(UserEntity user) {
        return new UserListItemResponse(
            user.getId(),
            user.getEmail(),
            user.getDisplayName(),
            user.getUsername(),
            user.getRole().getCode(),
            user.getStatus(),
            user.getCreatedAt(),
            user.getLastLoginAt(),
            user.isMustChangePassword(),
            user.getFirstName(),
            user.getLastName(),
            user.getDeletedAt()
        );
    }
}
