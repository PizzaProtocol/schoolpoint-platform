package ru.ildar.schoolpoint.context;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Scope;
import org.springframework.context.annotation.ScopedProxyMode;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.context.WebApplicationContext;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.tenant.TenantEntity;
import ru.ildar.schoolpoint.tenant.TenantRepository;

import java.util.Optional;

/**
 * Request-scoped implementation of {@link TenantContext}.
 *
 * <p>Resolution priority:
 * <ol>
 *   <li><b>X-Tenant</b> — request attribute set by
 *       {@link ContextInitializationFilter} from the HTTP header.
 *       Used for SYSTEM_ADMIN cross-tenant operations.</li>
 *   <li><b>CurrentUser / JWT</b> — tenant ID from the authenticated
 *       user's claims. The entity is reloaded from the database to
 *       ensure the freshest state (status, name, etc.) rather than
 *       relying on potentially stale JWT data.</li>
 *   <li>{@link Optional#empty()} — no tenant context.</li>
 * </ol>
 *
 * <p>This context does not perform any access control checks.
 * It only resolves <em>which</em> tenant is current, leaving
 * authorization to the security layer.
 *
 * <p>The resolved value is cached for the duration of the HTTP request,
 * so repeated calls to {@link #getCurrent()} do not re-execute the
 * resolution logic or re-query the database.
 *
 * @see ContextInitializationFilter
 * @see TenantContext
 */
@Component
@Scope(scopeName = WebApplicationContext.SCOPE_REQUEST,
       proxyMode = ScopedProxyMode.TARGET_CLASS)
public class RequestTenantContext implements TenantContext {

    private static final Logger log = LoggerFactory.getLogger(RequestTenantContext.class);

    private final HttpServletRequest request;
    private final TenantRepository tenantRepository;

    private Optional<TenantContextData> cached;

    public RequestTenantContext(HttpServletRequest request, TenantRepository tenantRepository) {
        this.request = request;
        this.tenantRepository = tenantRepository;
    }

    @Override
    public boolean hasCurrent() {
        return getCurrent().isPresent();
    }

    @Override
    public Optional<TenantContextData> getCurrent() {
        if (cached == null) {
            cached = resolve();
        }
        return cached;
    }

    private Optional<TenantContextData> resolve() {
        Optional<TenantContextData> fromHeader = resolveFromHeader();
        if (fromHeader.isPresent()) {
            return fromHeader;
        }

        return resolveFromJwt();
    }

    private Optional<TenantContextData> resolveFromHeader() {
        String headerValue = (String) request.getAttribute(ContextAttributes.TENANT_HEADER);
        if (headerValue == null || headerValue.isBlank()) {
            return Optional.empty();
        }
        Optional<TenantEntity> tenant = tenantRepository.findByCodeAndStatus(
            headerValue.toUpperCase(java.util.Locale.ROOT),
            ru.ildar.schoolpoint.tenant.TenantStatus.ACTIVE);
        if (tenant.isEmpty()) {
            log.warn("X-Tenant header value '{}' not found or not active", headerValue);
            return Optional.empty();
        }
        return Optional.of(TenantContextData.from(tenant.get()));
    }

    private Optional<TenantContextData> resolveFromJwt() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return Optional.empty();
        }
        Object principal = auth.getPrincipal();
        if (!(principal instanceof CurrentUser currentUser)) {
            return Optional.empty();
        }
        Long tenantId = currentUser.tenantId();
        if (tenantId == null) {
            return Optional.empty();
        }
        return tenantRepository.findById(tenantId)
            .map(TenantContextData::from);
    }
}
