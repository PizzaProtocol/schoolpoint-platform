package ru.ildar.schoolpoint.authorization.provider;

import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;

/**
 * Abstraction for providing the current authenticated user.
 * 
 * <p>Hides the underlying security implementation (Spring Security, OAuth2, Keycloak, etc.)
 * from domain policies and business logic.
 * 
 * <p>This enables:
 * - Testing with mock implementations
 * - Switching authentication providers without changing business code
 * - Multiple authentication strategies (JWT, OAuth2, API Keys, etc.)
 */
public interface CurrentUserProvider {
    
    /**
     * Get the current authenticated user.
     * 
     * @return the current user
     * @throws IllegalStateException if no user is authenticated
     */
    CurrentUser getCurrentUser();
    
    /**
     * Get the current authenticated user ID.
     * 
     * @return the current user ID
     * @throws IllegalStateException if no user is authenticated
     */
    Long getCurrentUserId();
    
    /**
     * Get the current user's primary role.
     * <p>Never returns null. Encapsulates all role resolution logic
     * (primaryRole, activeWorkspace, roles list) inside the provider.
     *
     * @return the current user's RoleCode
     * @throws IllegalStateException if no user is authenticated or no role can be resolved
     */
    RoleCode getCurrentRole();
    
    /**
     * Check if a user is currently authenticated.
     * 
     * @return true if authenticated, false otherwise
     */
    boolean isAuthenticated();
}
