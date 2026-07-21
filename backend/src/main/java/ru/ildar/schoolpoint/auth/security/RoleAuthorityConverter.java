package ru.ildar.schoolpoint.auth.security;

import org.springframework.security.core.authority.SimpleGrantedAuthority;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionService;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.util.Comparator;
import java.util.List;
import java.util.Set;

/**
 * Converts a user's effective permissions (computed by
 * {@link PermissionService}) into Spring Security
 * {@link org.springframework.security.core.GrantedAuthority} objects.
 *
 * <p>This converter is a TRANSPORT-ONLY adapter. It does NOT contain
 * any business logic for computing permissions — that responsibility
 * belongs exclusively to {@link PermissionService}.
 *
 * <p>Authorities are sorted deterministically for reproducible snapshots.
 */
public final class RoleAuthorityConverter {

    private final PermissionService permissionService;

    public RoleAuthorityConverter(PermissionService permissionService) {
        this.permissionService = permissionService;
    }

    /**
     * Converts the user's effective permissions to Spring Security
     * GrantedAuthority objects.
     *
     * <p>The actual permission computation is delegated to
     * {@link PermissionService#resolveEffectivePermissions(UserEntity)}.
     * This method only wraps the result in {@link SimpleGrantedAuthority}.
     */
    public List<SimpleGrantedAuthority> toAuthorities(UserEntity user) {
        if (user == null || user.getRole() == null) {
            return List.of();
        }

        Set<String> permissionCodes = permissionService.resolveEffectivePermissions(user);

        return permissionCodes.stream()
            .map(SimpleGrantedAuthority::new)
            .sorted(Comparator.comparing(SimpleGrantedAuthority::getAuthority))
            .toList();
    }

    public SimpleGrantedAuthority toPermissionAuthority(String permissionCode) {
        return new SimpleGrantedAuthority(permissionCode);
    }
}
