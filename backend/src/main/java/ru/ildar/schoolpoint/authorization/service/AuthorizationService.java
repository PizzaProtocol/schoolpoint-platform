package ru.ildar.schoolpoint.authorization.service;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.authorization.model.OwnableResource;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;

@Service
public class AuthorizationService {

    private final PermissionResolver permissionResolver;

    public AuthorizationService(PermissionResolver permissionResolver) {
        this.permissionResolver = permissionResolver;
    }

    // ========== Authentication-based (legacy, for callers not yet migrated) ==========

    public void requireOwnership(Authentication authentication, OwnableResource resource) {
        if (hasAuthority(authentication, "OWNERSHIP_BYPASS")) {
            return;
        }

        if (!isOwner(authentication, resource)) {
            throw new AccessDeniedException("You do not have permission to access this resource");
        }
    }

    public void requireOwnership(Authentication authentication, Long resourceOwnerId) {
        if (hasAuthority(authentication, "OWNERSHIP_BYPASS")) {
            return;
        }

        if (!getUserId(authentication).equals(resourceOwnerId)) {
            throw new AccessDeniedException("You do not have permission to access this resource");
        }
    }

    public boolean canAccess(Authentication authentication, OwnableResource resource) {
        if (hasAuthority(authentication, "OWNERSHIP_BYPASS")) {
            return true;
        }

        return isOwner(authentication, resource);
    }

    public boolean canAccess(Authentication authentication, Long resourceOwnerId) {
        if (hasAuthority(authentication, "OWNERSHIP_BYPASS")) {
            return true;
        }

        return getUserId(authentication).equals(resourceOwnerId);
    }

    public void requirePermission(Authentication authentication, String permissionCode) {
        if (!hasAuthority(authentication, permissionCode)) {
            throw new AccessDeniedException("Access denied: required permission " + permissionCode);
        }
    }

    // ========== CurrentUser-based ==========

    public void requireOwnership(CurrentUser currentUser, Long resourceOwnerId) {
        if (permissionResolver.hasPermission("OWNERSHIP_BYPASS")) {
            return;
        }

        if (!currentUser.userId().equals(resourceOwnerId)) {
            throw new AccessDeniedException("You do not have permission to access this resource");
        }
    }

    public void requirePermission(CurrentUser currentUser, String permissionCode) {
        if (!permissionResolver.hasPermission(permissionCode)) {
            throw new AccessDeniedException("Access denied: required permission " + permissionCode);
        }
    }

    public boolean hasAuthority(Authentication authentication, String authority) {
        return authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch(authority::equals);
    }

    private boolean isOwner(Authentication authentication, OwnableResource resource) {
        return getUserId(authentication).equals(resource.getOwnerId());
    }

    private Long getUserId(Authentication authentication) {
        if (authentication.getPrincipal() instanceof CurrentUser currentUser) {
            return currentUser.userId();
        }
        throw new AccessDeniedException("Invalid authentication principal");
    }
}