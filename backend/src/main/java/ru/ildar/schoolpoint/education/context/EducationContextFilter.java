package ru.ildar.schoolpoint.education.context;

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
 * Reads the {@code X-Education-System} HTTP header and stores
 * the resolved education system in a request attribute.
 *
 * <p>Rules:
 * <ul>
 *   <li>Header absent → request proceeds normally.</li>
 *   <li>Header present and valid → data is stored as a request attribute
 *       and available via {@link EducationContext} / {@link RequestEducationContext}
 *       later in the request lifecycle.</li>
 *   <li>Header present but system not found → catches
 *       {@link InvalidEducationSystemException} and responds
 *       with <strong>400 Bad Request</strong> via
 *       {@link HttpServletResponse#sendError(int, String)}.</li>
 * </ul>
 *
 * <p>Silently ignoring an invalid header would cause silent data
 * corruption (user thinks they are working in system X but data
 * goes to system Y). Explicit 400 prevents this.
 *
 * <h3>Storage mechanism</h3>
 * <p>This filter does <strong>not</strong> inject a request-scoped bean.
 * Spring's {@code @RequestScope} is backed by {@code RequestContextHolder},
 * which is only initialised inside {@code DispatcherServlet} — after
 * the servlet filter chain has completed. Accessing a request-scoped
 * bean from a filter that runs at {@code HIGHEST_PRECEDENCE + 5} would
 * throw {@code ScopeNotActiveException}.
 *
 * <p>Instead, the filter stores the resolved {@link EducationContextData}
 * in the {@link HttpServletRequest} attribute map, which is available
 * at all stages of request processing. The request-scoped
 * {@link RequestEducationContext} then reads from the same attribute
 * when {@link EducationContext#getCurrent()} is called later (from a
 * service or controller, where the request scope is active).
 *
 * <h3>Filter order</h3>
 * <p>Order constant: {@value #ORDER}.<p>
 * This filter runs after {@code CorrelationIdFilter} ({@code HIGHEST_PRECEDENCE})
 * and {@code RequestContextEnricher} ({@code HIGHEST_PRECEDENCE + 1}),
 * <strong>before</strong> Spring Security's {@code FilterChainProxy}
 * (registered at {@code LOWEST_PRECEDENCE - 50} by default via
 * {@code SecurityFilterAutoConfiguration}) and before
 * {@code AuditContextFilter} ({@code HIGHEST_PRECEDENCE + 10}).
 * This ordering guarantees the education context is available
 * before any security or audit logic executes.
 *
 * <p>If the filter order is changed, verify compatibility with:
 * <ol>
 *   <li>Security filters — they may need the education context for permissions.</li>
 *   <li>Audit filters — they may need the education context for audit records.</li>
 *   <li>Logging filters — {@code RequestLoggingFilter} at {@code LOWEST_PRECEDENCE - 1}.</li>
 * </ol>
 */
@Component
@Order(EducationContextFilter.ORDER)
public class EducationContextFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(EducationContextFilter.class);

    static final int ORDER = Ordered.HIGHEST_PRECEDENCE + 5;

    private static final Set<String> EXCLUDED_PREFIXES = Set.of(
        "/actuator",
        "/swagger-ui",
        "/v3/api-docs"
    );

    private static final Set<String> STATIC_EXTENSIONS = Set.of(
        "css", "js", "png", "jpg", "jpeg", "gif", "ico", "svg",
        "woff", "woff2", "ttf", "eot", "map"
    );

    private static final String FAVICON = "/favicon.ico";

    private final EducationSystemLookupService lookupService;

    public EducationContextFilter(EducationSystemLookupService lookupService) {
        this.lookupService = lookupService;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                     HttpServletResponse response,
                                     FilterChain filterChain) throws ServletException, IOException {

        String code = request.getHeader(EducationHttpHeaders.X_EDUCATION_SYSTEM);

        if (code == null || code.isBlank()) {
            filterChain.doFilter(request, response);
            return;
        }

        try {
            EducationContextData data = lookupService.lookupByCode(code);
            request.setAttribute(EducationContextAttributes.CURRENT_EDUCATION_SYSTEM, data);
        } catch (InvalidEducationSystemException e) {
            log.warn("Invalid X-Education-System header: '{}' — system not found", code);
            response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            response.setContentType("application/json");
            response.setCharacterEncoding("UTF-8");
            String json = "{\"message\":\"Bad Request: " + e.getMessage() + "\",\"code\":\"400\"}";
            response.getWriter().write(json);
            return;
        }

        filterChain.doFilter(request, response);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        if (FAVICON.equals(path)) {
            return true;
        }
        for (String prefix : EXCLUDED_PREFIXES) {
            if (path.startsWith(prefix)) {
                return true;
            }
        }
        return isStaticResource(path);
    }

    private static boolean isStaticResource(String path) {
        int dot = path.lastIndexOf('.');
        if (dot < 0 || dot == path.length() - 1) {
            return false;
        }
        String ext = path.substring(dot + 1);
        return STATIC_EXTENSIONS.contains(ext);
    }
}
