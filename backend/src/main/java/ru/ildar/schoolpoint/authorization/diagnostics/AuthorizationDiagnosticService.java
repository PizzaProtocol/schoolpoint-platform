package ru.ildar.schoolpoint.authorization.diagnostics;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerExecutionChain;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class AuthorizationDiagnosticService {

    private static final Logger log = LoggerFactory.getLogger(AuthorizationDiagnosticService.class);
    private static final Pattern PERMISSION_PATTERN = Pattern.compile(
            "hasAuthority\\(T\\(.*?PermissionCode\\)\\.(\\w+)\\)"
    );
    private static final String SEP = "─".repeat(64);

    private final AuthorizationDiagnosticProperties properties;
    private final RequestMappingHandlerMapping handlerMapping;
    private final RolePermissionRepository rolePermissionRepository;
    private final PermissionRepository permissionRepository;

    public AuthorizationDiagnosticService(AuthorizationDiagnosticProperties properties,
                                          @Qualifier("requestMappingHandlerMapping") RequestMappingHandlerMapping handlerMapping,
                                          RolePermissionRepository rolePermissionRepository,
                                          PermissionRepository permissionRepository) {
        this.properties = properties;
        this.handlerMapping = handlerMapping;
        this.rolePermissionRepository = rolePermissionRepository;
        this.permissionRepository = permissionRepository;
    }

    public boolean isEnabled() {
        return properties.isEnabled();
    }

    public AuthorizationDiagnosticResponse buildResponse(HttpServletRequest request) {
        if (!properties.isEnabled()) {
            return AuthorizationDiagnosticResponse.production();
        }

        String requestId = UUID.randomUUID().toString().substring(0, 8);
        String requiredPermission = extractRequiredPermission(request);

        return new AuthorizationDiagnosticResponse(
                "ACCESS_DENIED",
                "Access denied",
                requiredPermission,
                request.getMethod(),
                resolveOriginalUri(request),
                Instant.now().toString(),
                requestId
        );
    }

    public void logDiagnostics(HttpServletRequest request) {
        if (!properties.isEnabled()) {
            log.warn("Access denied: {} {}", request.getMethod(), resolveOriginalUri(request));
            return;
        }

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String requiredPermission = extractRequiredPermission(request);
        String originalUri = resolveOriginalUri(request);
        String requestId = UUID.randomUUID().toString().substring(0, 8);

        UserInfo userInfo = resolveUserInfo(auth);
        Set<String> userAuthorities = resolveUserAuthorities(auth);

        StringBuilder sb = new StringBuilder();
        sb.append("\n").append(SEP).append("\n");
        sb.append("AUTHORIZATION DENIED\n");
        sb.append(SEP).append("\n");

        // User info
        sb.append("User ID       : ").append(userInfo.userId).append("\n");
        sb.append("Username      : ").append(userInfo.username).append("\n");
        sb.append("Method        : ").append(request.getMethod()).append("\n");
        sb.append("Endpoint      : ").append(originalUri).append("\n");
        sb.append("Required Perm : ").append(requiredPermission != null ? requiredPermission : "(unknown)").append("\n");
        sb.append("Result        : DENIED\n");

        // User roles
        sb.append(SEP).append("\n");
        sb.append("USER ROLES\n");
        if (userInfo.roles.isEmpty()) {
            sb.append("  (none)\n");
        } else {
            for (String role : userInfo.roles) {
                sb.append("  • ").append(role).append("\n");
            }
        }

        // User authorities (effective permissions)
        sb.append(SEP).append("\n");
        sb.append("USER AUTHORITIES (effective permissions)\n");
        if (userAuthorities.isEmpty()) {
            sb.append("  (none)\n");
        } else {
            for (String auth_ : userAuthorities) {
                sb.append("  • ").append(auth_).append("\n");
            }
        }

        if (requiredPermission != null) {
            // Permission exists check
            boolean permissionExists = permissionRepository.findByCode(requiredPermission).isPresent();

            // Roles that grant this permission
            List<String> grantingRoles = rolePermissionRepository
                    .findRoleCodesByPermissionCode(requiredPermission)
                    .stream()
                    .map(Enum::name)
                    .sorted()
                    .toList();

            sb.append(SEP).append("\n");
            sb.append("PERMISSION ANALYSIS\n");
            sb.append("Permission exists    : ").append(permissionExists ? "YES" : "NO").append("\n");

            if (!permissionExists) {
                sb.append("Possible cause       : Permission '").append(requiredPermission)
                  .append("' does not exist in the permissions table\n");
                sb.append("Action required      : Add the permission via Flyway migration\n");
            } else {
                sb.append("Granted by roles     : ");
                if (grantingRoles.isEmpty()) {
                    sb.append("NONE\n");
                    sb.append("WARNING              : Permission exists but is NOT assigned to any role\n");
                    sb.append("Possible cause       : RBAC configuration gap — permission was created\n");
                    sb.append("                       but never added to role_permissions table\n");
                } else {
                    sb.append(String.join(", ", grantingRoles)).append("\n");
                }

                // Determine missing roles
                if (!grantingRoles.isEmpty()) {
                    List<String> missingRoles = grantingRoles.stream()
                            .filter(role -> !userInfo.roles.contains(role))
                            .sorted()
                            .toList();

                    if (!missingRoles.isEmpty()) {
                        sb.append("Missing roles        : ").append(String.join(", ", missingRoles)).append("\n");
                        sb.append("Explanation          : Required permission '").append(requiredPermission)
                          .append("' is granted by roles you don't have\n");
                    } else {
                        // User has ALL roles that grant this permission, but still denied
                        // This means the role->permission mapping is broken or there's another check
                        sb.append("MISMATCH             : User has all granting roles but access still denied\n");
                        sb.append("Possible causes:\n");
                        sb.append("  1. Permission was recently removed from role_permissions\n");
                        sb.append("  2. Another authorization check is blocking (mustChangePassword, etc.)\n");
                        sb.append("  3. Object-level authorization rejected the request\n");
                        sb.append("  4. Role permissions were not reloaded after role update\n");
                    }
                }
            }
        } else {
            sb.append(SEP).append("\n");
            sb.append("PERMISSION ANALYSIS\n");
            sb.append("Required permission  : (could not extract from @PreAuthorize)\n");
            sb.append("Expression type      : Not a simple hasAuthority(T(PermissionCode).XXX)\n");
            sb.append("Note                 : Diagnostic extraction supports simple hasAuthority only\n");
            sb.append("Action required      : Check the @PreAuthorize annotation on this endpoint\n");
        }

        sb.append(SEP).append("\n");

        log.warn(sb.toString());
    }

    public String extractRequiredPermission(HttpServletRequest request) {
        try {
            HandlerExecutionChain chain = handlerMapping.getHandler(request);
            if (chain == null) return null;

            Object handler = chain.getHandler();
            if (!(handler instanceof HandlerMethod handlerMethod)) return null;

            PreAuthorize preAuthorize = handlerMethod.getMethodAnnotation(PreAuthorize.class);
            if (preAuthorize == null) return null;

            String expression = preAuthorize.value();
            var matcher = PERMISSION_PATTERN.matcher(expression);
            if (matcher.find()) {
                return matcher.group(1);
            }
        } catch (Exception e) {
            log.trace("Could not extract required permission", e);
        }
        return null;
    }

    private UserInfo resolveUserInfo(Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            return new UserInfo("anonymous", "anonymous", "N/A", List.of());
        }
        if (auth.getPrincipal() instanceof ru.ildar.schoolpoint.auth.model.CurrentUser cu) {
            List<String> roles = cu.roles() != null ? List.copyOf(cu.roles()) : List.of();
            return new UserInfo(
                    String.valueOf(cu.userId()),
                    cu.username() != null ? cu.username() : "N/A",
                    cu.displayName() != null ? cu.displayName() : "N/A",
                    roles
            );
        }
        return new UserInfo("N/A", auth.getName(), "N/A", List.of());
    }

    private Set<String> resolveUserAuthorities(Authentication auth) {
        if (auth == null || auth.getAuthorities() == null) {
            return Set.of();
        }
        return auth.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.toUnmodifiableSet());
    }

    private static String resolveOriginalUri(HttpServletRequest request) {
        String attr = (String) request.getAttribute("audit.originalUri");
        if (attr != null) return attr;
        String errorUri = (String) request.getAttribute("jakarta.servlet.error.request_uri");
        if (errorUri != null) return errorUri;
        return request.getRequestURI();
    }

    private record UserInfo(String userId, String username, String displayName, List<String> roles) {}
}
