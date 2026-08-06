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

        String defaultWorkspace = resolveDefaultWorkspace(user);

        return new CurrentUserResponse(
                user.getId(),
                user.getEmail(),
                user.getUsername(),
                user.getDisplayName(),
                user.getGender(),
                user.getAvatarUrl(),
                roles,
                defaultWorkspace,
                permissions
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
