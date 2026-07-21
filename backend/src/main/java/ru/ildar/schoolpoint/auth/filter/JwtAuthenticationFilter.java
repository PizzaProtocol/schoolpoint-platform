package ru.ildar.schoolpoint.auth.filter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.auth.security.JwtAuthenticationToken;
import ru.ildar.schoolpoint.config.PublicEndpointMatcher;

import static ru.ildar.schoolpoint.auth.filter.JwtRequestAttributes.AUTH_HEADER;
import static ru.ildar.schoolpoint.auth.filter.JwtRequestAttributes.RAW_TOKEN;

import java.io.IOException;

public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(JwtAuthenticationFilter.class);
    private static final String BEARER_PREFIX = "Bearer ";
    private static final String EXPIRED_JWT = "ExpiredJwtException";
    private static final String MALFORMED_JWT = "MalformedJwtException";
    private static final String UNSUPPORTED_JWT = "UnsupportedJwtException";
    private static final String SIGNATURE_EXCEPTION = "SignatureException";

    private final AuthenticationManager authenticationManager;
    private final PublicEndpointMatcher publicEndpointMatcher;
    private final AuditFailureHandler auditFailureHandler;

    public JwtAuthenticationFilter(AuthenticationManager authenticationManager,
                                    PublicEndpointMatcher publicEndpointMatcher,
                                    AuditFailureHandler auditFailureHandler) {
        this.authenticationManager = authenticationManager;
        this.publicEndpointMatcher = publicEndpointMatcher;
        this.auditFailureHandler = auditFailureHandler;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (publicEndpointMatcher.matches(request)) {
            log.debug("[JWT_DIAG] Skipped (public endpoint): {}", request.getRequestURI());
            return true;
        }
        return false;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        String uri = request.getRequestURI();
        String method = request.getMethod();
        final String authHeader = request.getHeader("Authorization");

        log.warn("[JWT_STEP] ===== JwtAuthFilter ENTER =====");
        log.warn("[JWT_STEP] 1. URI: {} {}, Authorization present: {}",
                method, uri, authHeader != null);

        Authentication preAuth = SecurityContextHolder.getContext().getAuthentication();
        if (preAuth == null) {
            log.warn("[JWT_STEP] 1a. SecurityContext BEFORE: null");
        } else if (preAuth instanceof AnonymousAuthenticationToken) {
            log.warn("[JWT_STEP] 1a. SecurityContext BEFORE: ANONYMOUS - principal={}, authorities={}",
                    preAuth.getPrincipal(), preAuth.getAuthorities());
        } else {
            log.warn("[JWT_STEP] 1a. SecurityContext BEFORE: class={}, authenticated={}, name={}, principal={}",
                    preAuth.getClass().getSimpleName(), preAuth.isAuthenticated(),
                    preAuth.getName(), preAuth.getPrincipal());
        }

        if (authHeader == null || !authHeader.startsWith(BEARER_PREFIX)) {
            log.warn("[JWT_STEP] 2. NO Bearer token - passing through");
            request.setAttribute(AUTH_HEADER, authHeader);
            filterChain.doFilter(request, response);
            logAuthState("[JWT_STEP] 2a. AFTER chain (no token)", uri);
            return;
        }

        String tokenStr = authHeader.substring(BEARER_PREFIX.length());
        log.warn("[JWT_STEP] 3. Bearer token present: length={}, prefix='{}...'",
                tokenStr.length(),
                tokenStr.length() > 20 ? tokenStr.substring(0, 20) : tokenStr);

        try {
            log.warn("[JWT_STEP] 4. Creating JwtAuthenticationToken");
            Authentication authenticationRequest = new JwtAuthenticationToken(tokenStr);

            log.warn("[JWT_STEP] 5. Calling authenticationManager.authenticate()");
            Authentication authenticationResult = authenticationManager.authenticate(authenticationRequest);
            log.warn("[JWT_STEP] 6. Authentication SUCCESS - class={}, name={}, authenticated={}, authorities={}",
                    authenticationResult.getClass().getSimpleName(),
                    authenticationResult.getName(),
                    authenticationResult.isAuthenticated(),
                    authenticationResult.getAuthorities());

            if (authenticationResult.getPrincipal() != null) {
                log.warn("[JWT_STEP] 6a. Principal class={}, toString='{}'",
                        authenticationResult.getPrincipal().getClass().getName(),
                        authenticationResult.getPrincipal());
            }

            SecurityContextHolder.getContext().setAuthentication(authenticationResult);
            log.warn("[JWT_STEP] 7. SecurityContext.setAuthentication() completed");

            Authentication afterSet = SecurityContextHolder.getContext().getAuthentication();
            if (afterSet == null) {
                log.warn("[JWT_STEP] 7a. CRITICAL: SecurityContext is NULL immediately after setAuthentication!");
            } else {
                log.warn("[JWT_STEP] 7a. SecurityContext VERIFIED: class={}, authenticated={}, name={}",
                        afterSet.getClass().getSimpleName(), afterSet.isAuthenticated(), afterSet.getName());
            }

            log.info("[JWT_DIAG] SUCCESS URI: {} - principal: {}, authorities: {}",
                uri, authenticationResult.getName(), authenticationResult.getAuthorities());
        } catch (Exception e) {
            log.error("[JWT_STEP] 8. AUTHENTICATION FAILED - exceptionType: {}, message: '{}'",
                e.getClass().getName(), e.getMessage());

            log.warn("[JWT_STEP] 8a. Saving token to request attributes, then clearing context");
            request.setAttribute(AUTH_HEADER, authHeader);
            request.setAttribute(RAW_TOKEN, tokenStr);
            SecurityContextHolder.clearContext();

            log.warn("[JWT_STEP] 8b. Context cleared, calling auditFailureHandler");
            AuditEventType jwtEventType = resolveJwtEventType(e);
            if (jwtEventType != null) {
                auditFailureHandler.handleFailure(e, request, jwtEventType);
            } else {
                auditFailureHandler.handleFailure(e, request);
            }

            log.warn("[JWT_STEP] 8c. Re-throwing exception: {}", e.getClass().getName());
            throw e;
        }

        log.warn("[JWT_STEP] 9. Calling filterChain.doFilter() - auth is SET");
        filterChain.doFilter(request, response);
        logAuthState("[JWT_STEP] 9a. AFTER chain (authenticated)", uri);
        log.warn("[JWT_STEP] ===== JwtAuthFilter EXIT =====");
    }

    private static void logAuthState(String prefix, String uri) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) {
            log.debug("{} URI: {} - NO authentication in SecurityContext", prefix, uri);
        } else if (auth instanceof AnonymousAuthenticationToken) {
            log.debug("{} URI: {} - ANONYMOUS, principal: {}, authorities: {}",
                prefix, uri, auth.getPrincipal(), auth.getAuthorities());
        } else {
            log.debug("{} URI: {} - authenticated: {}, name: {}, principal: {}, authorities: {}",
                prefix, uri, auth.isAuthenticated(), auth.getName(), auth.getPrincipal(), auth.getAuthorities());
        }
    }

    private static AuditEventType resolveJwtEventType(Exception e) {
        String simpleName = e.getClass().getSimpleName();
        return switch (simpleName) {
            case EXPIRED_JWT -> AuditEventType.JWT_TOKEN_EXPIRED;
            case MALFORMED_JWT, UNSUPPORTED_JWT, SIGNATURE_EXCEPTION -> AuditEventType.JWT_TOKEN_INVALID;
            default -> {
                if (e.getCause() != null) {
                    String causeName = e.getCause().getClass().getSimpleName();
                    yield switch (causeName) {
                        case EXPIRED_JWT -> AuditEventType.JWT_TOKEN_EXPIRED;
                        case MALFORMED_JWT, SIGNATURE_EXCEPTION -> AuditEventType.JWT_TOKEN_INVALID;
                        default -> null;
                    };
                }
                yield null;
            }
        };
    }
}
