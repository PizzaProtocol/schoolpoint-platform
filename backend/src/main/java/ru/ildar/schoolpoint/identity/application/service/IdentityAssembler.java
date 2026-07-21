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
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Single source of truth for assembling the authenticated user representation.
 *
 * <p>Both {@code POST /api/v1/auth/login} and {@code GET /api/v1/identity/me}
 * must call {@link #assemble(UserEntity)} so that the frontend receives
 * identical user data regardless of the endpoint.
 *
 * <p>Responsibilities:
 * <ul>
 *   <li>Resolve effective permissions (once, via {@link PermissionService})</li>
 *   <li>Resolve workspaces (once, via {@link WorkspacePolicy})</li>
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
     * <p>The caller is responsible for ensuring the {@code role} association
     * is loaded (e.g. via {@code findByIdWithRole} or {@code @EntityGraph}).
     *
     * @param user the user entity with role eagerly loaded
     * @return the canonical identity response, never null
     */
    public IdentityResponse assemble(UserEntity user) {
        String primaryRole = user.getRole() != null
                ? user.getRole().getCode().name()
                : null;

        List<String> roles = primaryRole != null
                ? List.of(primaryRole)
                : List.of();

        Set<String> permissionCodes = permissionService.resolveEffectivePermissions(user);

        log.info("===== DIAG: IdentityAssembler.assemble() =====");
        log.info("IdentityAssembler permissions = {}", permissionCodes);
        log.info("==============================================");

        List<String> sortedPermissions = permissionCodes.stream()
                .sorted()
                .toList();

        EnumSet<Workspace> resolvedWorkspaces = workspacePolicy.resolve(
                user.getRole() != null ? List.of(user.getRole().getCode()) : List.of());
        List<String> availableWorkspaces = resolvedWorkspaces.stream()
                .map(Workspace::getSlug)
                .collect(Collectors.toList());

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
                sortedPermissions,
                availableWorkspaces
        );
    }
}
