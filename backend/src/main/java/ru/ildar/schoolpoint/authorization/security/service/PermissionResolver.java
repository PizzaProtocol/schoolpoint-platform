package ru.ildar.schoolpoint.authorization.security.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionService;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.Collections;
import java.util.Set;

/**
 * Resolves whether the current authenticated user holds a given permission.
 *
 * <p>Delegates entirely to {@link PermissionService} — the single source of
 * truth for effective permissions. The SYSTEM_ADMIN special case lives in
 * {@link PermissionService} and is automatically honoured here.
 *
 * <p>Used by ad-hoc permission checks outside {@code @PreAuthorize}
 * (e.g. imperative checks in services). {@code @PreAuthorize} expressions
 * continue to rely on the authorities attached to the authentication by
 * {@code RoleAuthorityConverter}.
 */
@Component
public class PermissionResolver {

    private final UserRepository userRepository;
    private final PermissionService permissionService;

    public PermissionResolver(UserRepository userRepository,
                              PermissionService permissionService) {
        this.userRepository = userRepository;
        this.permissionService = permissionService;
    }

    public boolean hasPermission(String permissionCode) {
        Set<String> codes = resolveCurrentUserPermissions();
        return codes != null && codes.contains(permissionCode);
    }

    public boolean hasAnyPermission(String... permissionCodes) {
        Set<String> codes = resolveCurrentUserPermissions();
        if (codes == null) {
            return false;
        }
        for (String code : permissionCodes) {
            if (codes.contains(code)) {
                return true;
            }
        }
        return false;
    }

    public Set<String> getAuthorityStrings() {
        Set<String> codes = resolveCurrentUserPermissions();
        return codes == null ? Collections.emptySet() : codes;
    }

    private Set<String> resolveCurrentUserPermissions() {
        CurrentUser currentUser = currentPrincipal();
        if (currentUser == null) {
            return Collections.emptySet();
        }
        UserEntity user = userRepository.findByIdWithRole(currentUser.userId()).orElse(null);
        if (user == null || user.getRole() == null) {
            return Collections.emptySet();
        }

        if (user.getRole().getCode() == RoleCode.SYSTEM_ADMIN) {
            return permissionService.loadAllActivePermissionCodes();
        }
        return permissionService.resolveEffectivePermissions(user);
    }

    private static CurrentUser currentPrincipal() {
        var auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return null;
        }
        if (auth.getPrincipal() instanceof CurrentUser currentUser) {
            return currentUser;
        }
        return null;
    }
}
