package ru.ildar.schoolpoint.user.service;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.auth.dto.CurrentUserResponse;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionService;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.exception.UserNotFoundException;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.workspace.model.Workspace;
import ru.ildar.schoolpoint.workspace.service.WorkspacePolicy;

import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PermissionService permissionService;
    private final WorkspacePolicy workspacePolicy;

    public UserService(UserRepository userRepository,
                       PermissionService permissionService,
                       WorkspacePolicy workspacePolicy) {
        this.userRepository = userRepository;
        this.permissionService = permissionService;
        this.workspacePolicy = workspacePolicy;
    }

    public CurrentUserResponse getCurrentUserById(Long userId) {
        UserEntity user = userRepository.findNonDeletedById(userId)
                .orElseThrow(() -> new UserNotFoundException("User not found with id: " + userId));

        Set<String> roles = userRepository.findRoleCodesByUserId(userId).stream()
                .map(Enum::name)
                .collect(java.util.stream.Collectors.toSet());
        Set<String> permissions = permissionService.resolveEffectivePermissions(user);

        EnumSet<Workspace> resolvedWorkspaces = workspacePolicy.resolve(
                user.getRole() != null ? List.of(user.getRole().getCode()) : List.of());
        Set<String> workspaceSlugs = resolvedWorkspaces.stream()
                .map(Workspace::getSlug)
                .collect(Collectors.toSet());
        String primaryWorkspace = resolvedWorkspaces.stream()
                .findFirst()
                .map(Workspace::getSlug)
                .orElse(null);

        return new CurrentUserResponse(
                user.getId(),
                user.getEmail(),
                user.getUsername(),
                user.getDisplayName(),
                user.getGender(),
                user.getAvatarUrl(),
                roles,
                primaryWorkspace,
                permissions,
                workspaceSlugs
        );
    }
}
