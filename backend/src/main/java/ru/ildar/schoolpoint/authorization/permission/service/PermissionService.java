package ru.ildar.schoolpoint.authorization.permission.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.permission.repository.UserPermissionAssignmentRepository;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.delegation.repository.PermissionGrantRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.Clock;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Single source of truth for permission resolution.
 *
 * <p>Responsibilities (only):
 * <ul>
 *   <li>Resolving a user's effective permission set</li>
 *   <li>Resolving role-level permission codes and ids</li>
 * </ul>
 *
 * <p><b>SYSTEM_ADMIN rule:</b> A user with the {@link RoleCode#SYSTEM_ADMIN} role
 * is granted every active permission in the {@code permissions} table.
 * All public methods in this service resolve SYSTEM_ADMIN permissions directly
 * from the permission catalog ({@link PermissionCatalogService}), never
 * from the {@code role_permissions} table. Permissions are assigned to the
 * SYSTEM_ADMIN role in {@code role_permissions} exactly once — at admin
 * creation — and are never re-synchronised after that.
 *
 * <p>For all other roles, effective permissions are the union of:
 * <ol>
 *   <li>permissions granted to the role via {@code role_permissions}</li>
 *   <li>directly assigned user permissions (when present)</li>
 *   <li>active, non-expired temporary permission grants</li>
 *   <li>workspace permission derived from the user's primary role
 *       (see {@link WorkspacePermissionResolver})</li>
 * </ol>
 *
 * <p><b>Single-role model:</b> The current RBAC model assumes exactly
 * <b>one primary role per user</b> ({@code UserEntity.role}). The workspace
 * permission is derived from this single role. When the model evolves to
 * support multiple roles, {@link WorkspacePermissionResolver} will need
 * to collect workspace permissions from all assigned roles.
 *
 * <p>This service is the only place in the application where the
 * permission resolution algorithm lives. No other service, controller, or
 * component is permitted to compute effective permissions.
 *
 * <p><b>Catalog reads</b> (active permissions, version, etc.) live in
 * {@link PermissionCatalogService}. This service does NOT depend on
 * {@code PermissionRepository} — all catalog data is fetched through
 * {@link PermissionCatalogService}.
 *
 * <p><b>Modular design:</b> each permission source has its own
 * {@code resolve*} method. {@link #resolveEffectivePermissions(UserEntity)}
 * is the orchestrator. New sources (organisation, inheritance, licence,
 * …) can be added by introducing a new {@code resolve*} method and
 * calling it from the orchestrator.
 */
@Service
@Slf4j
public class PermissionService {

    private final PermissionCatalogService permissionCatalogService;
    private final RolePermissionRepository rolePermissionRepository;
    private final UserPermissionAssignmentRepository userPermissionAssignmentRepository;
    private final PermissionGrantRepository permissionGrantRepository;
    private final RoleRepository roleRepository;
    private final WorkspacePermissionResolver workspacePermissionResolver;
    private final Clock clock;

    public PermissionService(
            PermissionCatalogService permissionCatalogService,
            RolePermissionRepository rolePermissionRepository,
            UserPermissionAssignmentRepository userPermissionAssignmentRepository,
            PermissionGrantRepository permissionGrantRepository,
            RoleRepository roleRepository,
            WorkspacePermissionResolver workspacePermissionResolver,
            Clock clock) {
        this.permissionCatalogService = permissionCatalogService;
        this.rolePermissionRepository = rolePermissionRepository;
        this.userPermissionAssignmentRepository = userPermissionAssignmentRepository;
        this.permissionGrantRepository = permissionGrantRepository;
        this.roleRepository = roleRepository;
        this.workspacePermissionResolver = workspacePermissionResolver;
        this.clock = clock;
    }

    // ------------------------------------------------------------------
    // Public API
    // ------------------------------------------------------------------

    /**
     * Resolves the complete set of effective permission codes for the given user.
     *
     * <p>For SYSTEM_ADMIN: returns the codes of every active permission in the
     * {@code permissions} table (sourced via {@link PermissionCatalogService}).
     *
     * <p>For other roles: returns the union of stored permissions and the
     * workspace permission derived from the user's role.
     *
     * <p>The current RBAC model assumes exactly <b>one primary role per user</b>
     * ({@code UserEntity.role}). See {@link WorkspacePermissionResolver} for
     * details on how the workspace permission is computed.
     *
     * @param user the target user; may be {@code null} (returns empty set)
     * @return immutable set of permission codes, never {@code null}
     */
    @Transactional(readOnly = true)
    public Set<String> resolveEffectivePermissions(UserEntity user) {
        if (user == null || user.getRole() == null) {
            return Collections.emptySet();
        }

        if (user.getRole().getCode() == RoleCode.SYSTEM_ADMIN) {
            return permissionCatalogService.getActivePermissionCodes();
        }

        Set<String> effective = resolveStoredPermissions(user);
        workspacePermissionResolver.resolve(user)
                .ifPresent(effective::add);

        return Collections.unmodifiableSet(effective);
    }

    /**
     * Resolves permissions stored in the database:
     * role_permissions, direct user assignments, and temporary grants.
     *
     * <p>Does <b>not</b> include derived permissions (workspace).
     */
    private Set<String> resolveStoredPermissions(UserEntity user) {
        Set<String> rolePerms = resolveRolePermissions(user);
        Set<String> directPerms = resolveDirectPermissions(user);
        Set<String> tempPerms = resolveTemporaryGrantPermissions(user);

        Set<String> effective = new HashSet<>();
        effective.addAll(rolePerms);
        effective.addAll(directPerms);
        effective.addAll(tempPerms);
        return effective;
    }

    /**
     * Returns the codes of every active permission in the system.
     *
     * <p>Delegates to {@link PermissionCatalogService} — this service
     * does not access the {@code permissions} table directly.
     */
    @Transactional(readOnly = true)
    public Set<String> loadAllActivePermissionCodes() {
        return permissionCatalogService.getActivePermissionCodes();
    }

    /**
     * Returns the permission codes for the given role.
     *
     * <p>For SYSTEM_ADMIN: returns the codes of every active permission in the
     * {@code permissions} table (sourced via {@link PermissionCatalogService}).
     *
     * <p>For other roles: returns codes from the {@code role_permissions} table.
     */
    @Transactional(readOnly = true)
    public Set<String> getRolePermissionCodes(RoleCode roleCode) {
        if (roleCode == RoleCode.SYSTEM_ADMIN) {
            return permissionCatalogService.getActivePermissionCodes();
        }
        return Collections.unmodifiableSet(
                rolePermissionRepository.findPermissionCodesByRoleCode(roleCode));
    }

    /**
     * Returns the permission ids for the given role.
     *
     * <p>For SYSTEM_ADMIN: returns the ids of every active permission in the
     * {@code permissions} table (sourced via {@link PermissionCatalogService}).
     *
     * <p>For other roles: returns ids from the {@code role_permissions} table.
     */
    @Transactional(readOnly = true)
    public Set<Long> getRolePermissionIds(Long roleId) {
        RoleEntity role = roleRepository.findById(roleId)
                .orElseThrow(() -> new NotFoundException("Role not found: " + roleId));
        if (role.getCode() == RoleCode.SYSTEM_ADMIN) {
            return permissionCatalogService.findAllActive().stream()
                    .map(PermissionEntity::getId)
                    .collect(Collectors.toUnmodifiableSet());
        }
        return Collections.unmodifiableSet(
                rolePermissionRepository.findPermissionIdsByRoleId(roleId));
    }

    // ------------------------------------------------------------------
    // Permission sources (one per source)
    // ------------------------------------------------------------------

    /**
     * Permissions granted to the user's role via {@code role_permissions}.
     */
    private Set<String> resolveRolePermissions(UserEntity user) {
        return rolePermissionRepository.findPermissionCodesByRoleId(user.getRole().getId());
    }

    /**
     * Permissions directly assigned to the user via
     * {@code user_permission_assignments}.
     */
    private Set<String> resolveDirectPermissions(UserEntity user) {
        return userPermissionAssignmentRepository.findPermissionCodesByUserId(user.getId());
    }

    /**
     * Active, non-expired temporary permission grants for the user.
     */
    private Set<String> resolveTemporaryGrantPermissions(UserEntity user) {
        return new HashSet<>(
                permissionGrantRepository.findActiveGrantPermissionCodes(
                        user.getId(), clock.instant()));
    }
}
