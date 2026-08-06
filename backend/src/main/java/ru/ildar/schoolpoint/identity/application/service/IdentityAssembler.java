package ru.ildar.schoolpoint.identity.application.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionService;
import ru.ildar.schoolpoint.identity.application.dto.response.IdentityResponse;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.workspace.model.Workspace;
import ru.ildar.schoolpoint.workspace.service.WorkspacePolicy;

import java.util.EnumSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * Single source of truth for assembling the authenticated user representation.
 *
 * <p>Both {@code POST /api/v1/auth/login} and {@code GET /api/v1/identity/me}
 * must call {@link #assemble(UserEntity)} so that the frontend receives
 * identical user data regardless of the endpoint.
 *
 * <p>Responsibilities:
 * <ul>
 *   <li>Obtains effective permissions from {@link PermissionService}</li>
 *   <li>Obtains default workspace from {@link WorkspacePolicy}</li>
 *   <li>Extract primary role from the user's role entity</li>
 *   <li>Build the canonical {@link IdentityResponse}</li>
 * </ul>
 *
 * <p>No business logic lives here — only assembly. All decisions about
 * permissions, roles, and workspaces are delegated to their respective services.
 */
@Component
@Slf4j
public class IdentityAssembler {

    private final PermissionService permissionService;
    private final WorkspacePolicy workspacePolicy;

    public IdentityAssembler(PermissionService permissionService,
                             WorkspacePolicy workspacePolicy) {
        this.permissionService = permissionService;
        this.workspacePolicy = workspacePolicy;
    }

    /**
     * Assembles the full user identity from a fully-loaded {@link UserEntity}.
     *
     * <p>This method does not perform any database queries. It expects the
     * caller to have already loaded the {@code UserEntity} with its
     * {@code role} association (e.g. via {@code findByIdWithRole} or
     * {@code @EntityGraph}).
     *
     * @param user the user entity with role eagerly loaded
     * @return the canonical identity response, never null
     */
    public IdentityResponse assemble(UserEntity user) {
        Objects.requireNonNull(user, "user must not be null");
        String primaryRole = user.getRole() != null
                ? user.getRole().getCode().name()
                : null;

        List<String> roles = primaryRole != null
                ? List.of(primaryRole)
                : List.of();

        Set<String> permissionCodes = permissionService.resolveEffectivePermissions(user);

        List<String> sortedPermissions = permissionCodes.stream()
                .sorted()
                .toList();

        String defaultWorkspace = resolveDefaultWorkspace(user);

        return new IdentityResponse(
                user.getId(),
                user.getUsername(),
                user.getDisplayName(),
                user.getEmail(),
                user.getStatus(),
                user.getGender(),
                user.getAvatarUrl(),
                user.isEmailVerified(),
                user.isMustChangePassword(),
                user.getCreatedAt(),
                primaryRole,
                roles,
                defaultWorkspace,
                sortedPermissions
        );
    }

    private String resolveDefaultWorkspace(UserEntity user) {
        if (user.getRole() == null) {
            return null;
        }
        EnumSet<Workspace> workspaces = workspacePolicy.resolve(
                List.of(user.getRole().getCode()));
        return workspaces.stream()
                .findFirst()
                .map(Workspace::getSlug)
                .orElse(null);
    }
}
