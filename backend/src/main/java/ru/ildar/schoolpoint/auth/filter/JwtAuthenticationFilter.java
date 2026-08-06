package ru.ildar.schoolpoint.auth.filter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.core.Authentication;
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
        return publicEndpointMatcher.matches(request);
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        final String authHeader = request.getHeader("Authorization");

        if (authHeader == null || !authHeader.startsWith(BEARER_PREFIX)) {
            request.setAttribute(AUTH_HEADER, authHeader);
            filterChain.doFilter(request, response);
            return;
        }

        String tokenStr = authHeader.substring(BEARER_PREFIX.length());

        try {
            Authentication authenticationRequest = new JwtAuthenticationToken(tokenStr);
            Authentication authenticationResult = authenticationManager.authenticate(authenticationRequest);
            SecurityContextHolder.getContext().setAuthentication(authenticationResult);

            log.info("[DIAG_AUTH] Authentication created for user: {}", authenticationResult.getName());
            log.info("[DIAG_AUTH] Principal class: {}", authenticationResult.getPrincipal().getClass().getName());
            log.info("[DIAG_AUTH] Authorities ({}):", authenticationResult.getAuthorities().size());
            for (var a : authenticationResult.getAuthorities()) {
                log.info("  -> {}", a.getAuthority());
            }
        } catch (Exception e) {
            request.setAttribute(AUTH_HEADER, authHeader);
            request.setAttribute(RAW_TOKEN, tokenStr);
            SecurityContextHolder.clearContext();

            AuditEventType jwtEventType = resolveJwtEventType(e);
            if (jwtEventType != null) {
                auditFailureHandler.handleFailure(e, request, jwtEventType);
            } else {
                auditFailureHandler.handleFailure(e, request);
            }

            throw e;
        }

        filterChain.doFilter(request, response);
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
