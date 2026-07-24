package ru.ildar.schoolpoint.context;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Set;

/**
 * Reads X-Tenant and X-School-Id headers and stores them in request attributes
 * for lazy resolution by context beans.
 *
 * <p>This filter runs before {@code EducationContextFilter} and before
 * Spring Security. Headers are stored as request attributes and consumed
 * later by {@link TenantContext}, {@link SchoolContext} on first access.
 *
 * <p>Only {@code X-Tenant} header is consumed here (for SYSTEM_ADMIN).
 * Regular users get tenant from JWT via {@link RequestTenantContext}.
 */
@Component
@Order(ContextInitializationFilter.ORDER)
public class ContextInitializationFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(ContextInitializationFilter.class);

    static final int ORDER = Ordered.HIGHEST_PRECEDENCE + 4;

    private static final Set<String> EXCLUDED_PREFIXES = Set.of(
        "/actuator", "/swagger-ui", "/v3/api-docs"
    );

    private static final Set<String> STATIC_EXTENSIONS = Set.of(
        "css", "js", "png", "jpg", "jpeg", "gif", "ico", "svg",
        "woff", "woff2", "ttf", "eot", "map"
    );

    private static final String FAVICON = "/favicon.ico";

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {

        // Store X-Tenant header value for lazy resolution
        String tenantHeader = request.getHeader(ContextHttpHeaders.X_TENANT);
        if (tenantHeader != null && !tenantHeader.isBlank()) {
            request.setAttribute(ContextAttributes.TENANT_HEADER, tenantHeader.trim());
        }

        // Store X-School-Id header value for lazy resolution
        String schoolHeader = request.getHeader(ContextHttpHeaders.X_SCHOOL_ID);
        if (schoolHeader != null && !schoolHeader.isBlank()) {
            request.setAttribute(ContextAttributes.SCHOOL_ID_HEADER, schoolHeader.trim());
        }

        filterChain.doFilter(request, response);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        if (FAVICON.equals(path)) return true;
        for (String prefix : EXCLUDED_PREFIXES) {
            if (path.startsWith(prefix)) return true;
        }
        return isStaticResource(path);
    }

    private static boolean isStaticResource(String path) {
        int dot = path.lastIndexOf('.');
        if (dot < 0 || dot == path.length() - 1) return false;
        return STATIC_EXTENSIONS.contains(path.substring(dot + 1));
    }
}
