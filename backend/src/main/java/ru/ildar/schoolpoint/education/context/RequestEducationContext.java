package ru.ildar.schoolpoint.education.context;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.annotation.Scope;
import org.springframework.context.annotation.ScopedProxyMode;
import org.springframework.stereotype.Component;
import org.springframework.web.context.WebApplicationContext;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;

import java.util.Optional;

/**
 * Request-scoped implementation of {@link EducationContext}.
 *
 * <p>Resolution priority:
 * <ol>
 *   <li><b>X-Education-System header</b> — set as a request attribute
 *       by {@link EducationContextFilter}. The header value is validated
 *       (tenant membership, existence) before being stored.</li>
 *   <li><b>SchoolContext</b> — the education system assigned to the
 *       current school. This value is implicitly valid for the tenant
 *       since the school itself belongs to the tenant.</li>
 *   <li>{@link Optional#empty()} — no education system context.</li>
 * </ol>
 *
 * <p>The resolved value is cached for the duration of the HTTP request,
 * so repeated calls to {@link #getCurrent()} do not re-query the database.
 */
@Component
@Scope(scopeName = WebApplicationContext.SCOPE_REQUEST,
       proxyMode = ScopedProxyMode.TARGET_CLASS)
public class RequestEducationContext implements EducationContext {

    private final HttpServletRequest request;
    private final SchoolContext schoolContext;
    private final EducationSystemRepository educationSystemRepository;

    private Optional<EducationContextData> cached;

    public RequestEducationContext(HttpServletRequest request,
                                    SchoolContext schoolContext,
                                    EducationSystemRepository educationSystemRepository) {
        this.request = request;
        this.schoolContext = schoolContext;
        this.educationSystemRepository = educationSystemRepository;
    }

    @Override
    public boolean hasCurrent() {
        return getCurrent().isPresent();
    }

    @Override
    public Optional<EducationContextData> getCurrent() {
        if (cached == null) {
            cached = resolve();
        }
        return cached;
    }

    private Optional<EducationContextData> resolve() {
        EducationContextData headerValue = (EducationContextData) request.getAttribute(
            EducationContextAttributes.CURRENT_EDUCATION_SYSTEM);
        if (headerValue != null) {
            return Optional.of(headerValue);
        }

        return resolveFromSchool();
    }

    private Optional<EducationContextData> resolveFromSchool() {
        return schoolContext.getCurrent()
            .flatMap(school -> {
                Long eduSystemId = school.educationSystemId();
                if (eduSystemId == null) {
                    return Optional.empty();
                }
                return educationSystemRepository.findById(eduSystemId)
                    .map(EducationContextData::from);
            });
    }
}
