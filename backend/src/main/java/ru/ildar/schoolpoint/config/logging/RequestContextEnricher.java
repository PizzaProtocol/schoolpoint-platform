package ru.ildar.schoolpoint.config.logging;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import ru.ildar.schoolpoint.auth.model.CurrentUser;

import java.io.IOException;
import java.util.UUID;

/**
 * Populates MDC with request context fields. No logging — only context enrichment.
 * Runs after CorrelationIdFilter (HIGHEST_PRECEDENCE) and before RequestLoggingFilter.
 *
 * MDC fields: requestId, method, uri, ip, userId, username
 *
 * <p>The {@code uri} MDC value is sanitized before storage: sensitive path segments
 * (e.g. invitation tokens) are masked so they never leak into MDC-based logs
 * (JSON, access logs, or any appender that reads %X{uri}).
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
public class RequestContextEnricher extends OncePerRequestFilter {

    public static final String REQUEST_ID = "requestId";
    public static final String METHOD = "method";
    public static final String URI = "uri";
    public static final String IP = "ip";
    public static final String USER_ID = "userId";
    public static final String USERNAME = "username";

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        MDC.put(REQUEST_ID, UUID.randomUUID().toString());
        MDC.put(METHOD, request.getMethod());
        MDC.put(URI, sanitizeUri(request.getRequestURI()));
        MDC.put(IP, resolveClientIp(request));

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && !(auth instanceof AnonymousAuthenticationToken)) {
            Object principal = auth.getPrincipal();
            if (principal instanceof CurrentUser cu) {
                MDC.put(USER_ID, String.valueOf(cu.userId()));
                MDC.put(USERNAME, cu.username());
            }
        }

        try {
            chain.doFilter(request, response);
        } finally {
            clearMdc();
        }
    }

    private static void clearMdc() {
        MDC.remove(REQUEST_ID);
        MDC.remove(METHOD);
        MDC.remove(URI);
        MDC.remove(IP);
        MDC.remove(USER_ID);
        MDC.remove(USERNAME);
    }

    /**
     * Replaces sensitive path segments (e.g. invitation tokens) with a masked placeholder
     * so the raw token never enters MDC or any log derived from it.
     *
     * <p>Invitation URLs look like:
     * {@code /api/v1/onboarding/invitations/<token>} or
     * {@code /api/v1/onboarding/invitations/<token>/accept}
     *
     * @param uri raw request URI from {@link HttpServletRequest#getRequestURI()}
     * @return URI with sensitive path segments masked
     */
    static String sanitizeUri(String uri) {
        if (uri == null || uri.isBlank()) {
            return uri;
        }
        return SensitiveDataMasker.maskInvitationTokenInPath(uri);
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
