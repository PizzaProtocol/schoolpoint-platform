package ru.ildar.schoolpoint.authorization.provider.impl;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.authorization.provider.CurrentUserProvider;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;

/**
 * Spring Security implementation of CurrentUserProvider.
 * 
 * <p>This adapter bridges Spring Security's Authentication model
 * with the domain-level CurrentUserProvider abstraction.
 * 
 * <p>Infrastructure layer - should not be used directly in domain policies.
 */
@Component
public class SpringSecurityCurrentUserProvider implements CurrentUserProvider {
    
    @Override
    public CurrentUser getCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new AccessDeniedException("No authenticated user found");
        }
        
        if (authentication.getPrincipal() instanceof CurrentUser currentUser) {
            return currentUser;
        }
        
        throw new AccessDeniedException("Invalid authentication principal type");
    }
    
    @Override
    public Long getCurrentUserId() {
        return getCurrentUser().userId();
    }

    @Override
    public RoleCode getCurrentRole() {
        var roles = getCurrentUser().roles();
        if (roles.isEmpty()) {
            throw new AccessDeniedException("Current user has no roles");
        }
        return RoleCode.valueOf(roles.getFirst());
    }
    
    @Override
    public boolean isAuthenticated() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.isAuthenticated() 
                && authentication.getPrincipal() instanceof CurrentUser;
    }
}
