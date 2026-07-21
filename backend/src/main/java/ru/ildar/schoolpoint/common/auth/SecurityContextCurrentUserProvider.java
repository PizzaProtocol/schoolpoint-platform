package ru.ildar.schoolpoint.common.auth;

import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.auth.model.CurrentUser;

@Component
public class SecurityContextCurrentUserProvider implements CurrentUserProvider {

    @Override
    public Long getCurrentUserId() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            throw new IllegalStateException("User must be authenticated");
        }
        var principal = auth.getPrincipal();
        if (principal instanceof CurrentUser currentUser) {
            return currentUser.id();
        }
        throw new IllegalStateException(
                "Unsupported principal type: " + (principal != null ? principal.getClass() : "null"));
    }
}
