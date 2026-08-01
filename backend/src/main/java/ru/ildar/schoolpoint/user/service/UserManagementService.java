package ru.ildar.schoolpoint.user.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.UserManagementDetails;
import ru.ildar.schoolpoint.authorization.security.model.AdministrativeRoles;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.user.dto.UpdateUserRequest;
import ru.ildar.schoolpoint.user.dto.response.UserDetailsResponse;
import ru.ildar.schoolpoint.user.dto.response.UserListItemResponse;
import ru.ildar.schoolpoint.user.dto.response.UserStatisticsResponse;
import ru.ildar.schoolpoint.user.entity.ProfileUpdateResult;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.mapper.UserMapper;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class UserManagementService {

    private final UserRepository userRepository;
    private final Audit audit;
    private final UserMapper userMapper;

    @Transactional(readOnly = true)
    public Page<UserListItemResponse> getUsers(Pageable pageable, String search, RoleCode role, String status) {
        UserStatus statusFilter = validateStatusFilter(status);
        String searchPattern = search != null ? "%" + search.toLowerCase(Locale.ROOT) + "%" : null;
        log.debug("USER_SEARCH search={} pattern={} role={} status={}", search, searchPattern, role, statusFilter);
        Page<UserEntity> page = userRepository.findUsers(searchPattern, role, statusFilter, pageable);
        log.debug("USER_SEARCH_RESULT count={} totalElements={}", page.getContent().size(), page.getTotalElements());
        return page.map(userMapper::toListItem);
    }

    @Transactional(readOnly = true)
    public Page<UserListItemResponse> getAllUsers(Pageable pageable, String search, RoleCode role, UserStatus status) {
        String searchPattern = search != null ? "%" + search.toLowerCase(Locale.ROOT) + "%" : null;
        Page<UserEntity> page = userRepository.findAllUsers(searchPattern, role, status, pageable);
        return page.map(userMapper::toListItem);
    }

    @Transactional(readOnly = true)
    public Page<UserListItemResponse> getDeletedUsers(String search, Pageable pageable) {
        return getAllUsers(pageable, search, null, UserStatus.DELETED);
    }

    @Transactional(readOnly = true)
    public UserDetailsResponse getUserById(Long id) {
        UserEntity user = userRepository.findByIdWithRole(id)
            .orElseThrow(() -> new NotFoundException("User not found: " + id));
        return userMapper.toDetails(user);
    }

    @Transactional
    public UserDetailsResponse updateUser(Long id, UpdateUserRequest request) {
        UserEntity user = userRepository.findByIdWithRole(id)
            .orElseThrow(() -> new NotFoundException("User not found: " + id));

        if (request.email() != null
            && userRepository.existsByEmailIgnoreCaseAndIdNot(request.email(), id)) {
            throw new DuplicateException("Email is already in use");
        }

        Map<String, Object> before = new HashMap<>();
        before.put("displayName", user.getDisplayName());
        before.put("email", user.getEmail());
        before.put("gender", user.getGender() != null ? user.getGender().name() : null);
        before.put("firstName", user.getFirstName());
        before.put("lastName", user.getLastName());
        before.put("avatarUrl", user.getAvatarUrl());

        ProfileUpdateResult result = user.updatePersonalInfo(
            request.displayName(),
            request.email(),
            request.gender(),
            request.avatarUrl(),
            request.firstName(),
            request.lastName()
        );

        if (result.hasChanges()) {
            Map<String, Object> changedFieldMap = new HashMap<>();
            for (String field : result.changedFields()) {
                changedFieldMap.put(field, before.get(field));
            }
            audit.record()
                .custom(AuditEventType.USER_UPDATED_BY_ADMIN, "USER", id.toString(), user.getDisplayName(),
                        UserManagementDetails.updated(id, user.getUsername(), changedFieldMap))
                .commit();
        }
        return userMapper.toDetails(user);
    }

    @Transactional(readOnly = true)
    public UserStatisticsResponse getStatistics() {
        long total = userRepository.countByStatusNot(UserStatus.DELETED);
        long active = userRepository.countByStatus(UserStatus.ACTIVE);
        long blocked = userRepository.countByStatus(UserStatus.BLOCKED);
        long deleted = userRepository.countByStatus(UserStatus.DELETED);
        long administrators = userRepository.countUsersByRoleCodes(
            AdministrativeRoles.ALL, UserStatus.DELETED);
        long contentManagers = userRepository.countByRoleCodeAndStatusNot(
            RoleCode.CONTENT_MANAGER, UserStatus.DELETED);
        long teachers = userRepository.countByRoleCodeAndStatusNot(RoleCode.TEACHER, UserStatus.DELETED);
        long students = userRepository.countByRoleCodeAndStatusNot(RoleCode.STUDENT, UserStatus.DELETED);
        long parents = userRepository.countByRoleCodeAndStatusNot(RoleCode.PARENT, UserStatus.DELETED);

        return new UserStatisticsResponse(total, active, blocked, deleted, administrators, contentManagers, teachers, students, parents);
    }

    @Transactional(readOnly = true)
    public UserStatisticsResponse getDeveloperStatistics() {
        long total = userRepository.count();
        long active = userRepository.countByStatus(UserStatus.ACTIVE);
        long blocked = userRepository.countByStatus(UserStatus.BLOCKED);
        long deleted = userRepository.countByStatus(UserStatus.DELETED);
        long administrators = userRepository.countUsersByRoleCodesIncludingDeleted(
            AdministrativeRoles.ALL);
        long contentManagers = userRepository.countByRoleCode(RoleCode.CONTENT_MANAGER);
        long teachers = userRepository.countByRoleCode(RoleCode.TEACHER);
        long students = userRepository.countByRoleCode(RoleCode.STUDENT);
        long parents = userRepository.countByRoleCode(RoleCode.PARENT);

        return new UserStatisticsResponse(total, active, blocked, deleted, administrators, contentManagers, teachers, students, parents);
    }

    private static UserStatus validateStatusFilter(String status) {
        if (status == null || status.isBlank()) return null;
        String trimmed = status.trim().toUpperCase(Locale.ROOT);
        try {
            UserStatus parsed = UserStatus.valueOf(trimmed);
            if (parsed == UserStatus.DELETED) {
                throw new BusinessException("Filtering by DELETED status is not supported");
            }
            return parsed;
        } catch (IllegalArgumentException e) {
            throw new BusinessException("Unknown user status: " + status);
        }
    }

}
