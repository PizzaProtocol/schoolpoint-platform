package ru.ildar.schoolpoint.audit.resolver;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.MDC;
import org.springframework.core.annotation.Order;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import ru.ildar.schoolpoint.audit.model.ActorType;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.audit.model.AuditContext;

import java.util.List;
import java.util.Optional;

@Component
@Order(100)
public class WebAuditContextProvider implements AuditContextProvider {

    @Override
    public boolean supports() {
        return RequestContextHolder.getRequestAttributes() != null;
    }

    @Override
    public Optional<AuditContext> resolve() {
        RequestAttributes attrs = RequestContextHolder.getRequestAttributes();
        if (attrs instanceof ServletRequestAttributes servletAttrs) {
            HttpServletRequest request = servletAttrs.getRequest();

            String ip = resolveClientIp(request);
            String userAgent = request.getHeader("User-Agent");
            Long actorId = null;
            String actorUsername = null;
            String actorDisplayName = null;
            List<String> actorRoles = null;
            ActorType actorType = null;

            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && !(auth instanceof AnonymousAuthenticationToken) && auth.isAuthenticated()) {
                Object principal = auth.getPrincipal();
                if (principal instanceof CurrentUser cu) {
                    actorId = cu.userId();
                    actorUsername = cu.username();
                    actorDisplayName = cu.displayName();
                    actorRoles = cu.roles();
                    actorType = cu.roles() != null && cu.roles().contains("SYSTEM_ADMIN")
                        ? ActorType.SYSTEM_ADMIN
                        : ActorType.USER;
                } else if (principal instanceof UserDetails userDetails) {
                    actorUsername = userDetails.getUsername();
                    actorType = ActorType.USER;
                } else if (principal instanceof String username) {
                    actorUsername = username;
                    actorType = ActorType.USER;
                } else {
                    actorUsername = auth.getName();
                    actorType = ActorType.USER;
                }
            }

            if (actorRoles == null || actorRoles.isEmpty()) {
                actorRoles = resolveRolesFromAuthorities(auth);
                // Fallback: если это системный администратор по username или id=1,
                // но роль не загружена (lazy load / null), восстанавливаем SYSTEM_ADMIN
                if ((actorRoles == null || actorRoles.isEmpty())
                        && (actorUsername != null
                        && (actorUsername.equals("Системный администратор")
                            || actorUsername.equals("SYSTEM")))
                        || (actorId != null && actorId == 1L)) {
                    actorRoles = List.of("SYSTEM_ADMIN");
                    actorType = ActorType.SYSTEM_ADMIN;
                }
            }

            if (actorType == null) {
                actorType = ActorType.USER;
            }

            if (actorDisplayName == null || actorDisplayName.isBlank()) {
                actorDisplayName = "Системный администратор";
            }

            String correlationId = MDC.get("correlationId");

            return Optional.of(new AuditContext(actorId, actorUsername, actorDisplayName, actorRoles, actorType, ip, correlationId, userAgent));
        }
        return Optional.empty();
    }

    private static List<String> resolveRolesFromAuthorities(Authentication auth) {
        if (auth == null) return List.of();
        return auth.getAuthorities().stream()
            .map(GrantedAuthority::getAuthority)
            .filter(a -> a.startsWith("ROLE_"))
            .map(a -> a.substring(5))
            .toList();
    }

    private static String resolveClientIp(HttpServletRequest request) {
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            String firstIp = xff.split(",")[0].trim();
            if (!firstIp.isEmpty()) {
                return firstIp;
            }
        }
        String remoteAddr = request.getRemoteAddr();
        return "0:0:0:0:0:0:0:1".equals(remoteAddr) ? "127.0.0.1" : remoteAddr;
    }
}
