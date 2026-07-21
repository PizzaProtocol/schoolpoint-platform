package ru.ildar.schoolpoint.auth.web;

import org.springframework.core.MethodParameter;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;

/**
 * Argument resolver for injecting CurrentUser into controller methods.
 *
 * <p>Supports two styles:
 * <ul>
 *   <li>Parameter of type {@link CurrentUser} without annotation (legacy/direct)</li>
 *   <li>Parameter annotated with {@link CurrentUser} (explicit)</li>
 * </ul>
 *
 * <p>This resolver safely extracts the CurrentUser from the SecurityContext
 * and performs defensive programming to handle edge cases.
 *
 * <p><b>Security Notes:</b>
 * <ul>
 *   <li>Explicitly rejects anonymous authentication (AnonymousAuthenticationToken)</li>
 *   <li>Exception messages do not leak internal implementation details</li>
 * </ul>
 */
@Component
public class CurrentUserArgumentResolver implements HandlerMethodArgumentResolver {

    @Override
    public boolean supportsParameter(MethodParameter parameter) {
        return parameter.getParameterType().equals(CurrentUser.class);
    }

    @Override
    public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer mavContainer,
                                   NativeWebRequest webRequest, WebDataBinderFactory binderFactory) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();

        // Defensive: Check for null authentication
        if (authentication == null) {
            throw new AccessDeniedException("User not authenticated");
        }

        // Defensive: Explicitly check for anonymous authentication
        // AnonymousAuthenticationToken has isAuthenticated() == true, so we must check type
        if (authentication instanceof AnonymousAuthenticationToken) {
            throw new AccessDeniedException("User not authenticated");
        }

        // Defensive: Check for non-authenticated (shouldn't happen for our token, but safe)
        if (!authentication.isAuthenticated()) {
            throw new AccessDeniedException("User not authenticated");
        }

        Object principal = authentication.getPrincipal();

        // Defensive: Check for null principal
        if (principal == null) {
            throw new AccessDeniedException("User not authenticated");
        }

        // Defensive: Check for unexpected principal type
        if (!(principal instanceof CurrentUser)) {
            throw new AccessDeniedException("User not authenticated");
        }

        return principal;
    }
}
