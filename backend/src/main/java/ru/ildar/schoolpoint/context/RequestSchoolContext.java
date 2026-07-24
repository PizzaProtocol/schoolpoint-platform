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
import ru.ildar.schoolpoint.school.SchoolRepository;
import ru.ildar.schoolpoint.user.repository.StudentProfileRepository;
import ru.ildar.schoolpoint.user.repository.TeacherProfileRepository;

import java.util.Optional;

/**
 * Request-scoped implementation of {@link SchoolContext}.
 *
 * <p>Resolution priority:
 * <ol>
 *   <li><b>X-School-Id header</b> — request attribute set by
 *       {@link ContextInitializationFilter} from the HTTP header.
 *       Used for admin cross-school operations.</li>
 *   <li><b>User profile</b> — resolved from the authenticated user's
 *       profile. <b>Teacher</b> profile is checked first; if no teacher
 *       profile exists, <b>Student</b> profile is tried. This priority
 *       mirrors the fact that a user cannot hold both roles
 *       simultaneously in the current domain model.</li>
 *   <li>{@link Optional#empty()} — no school context.</li>
 * </ol>
 *
 * <p>The resolved school is fetched together with its {@code organization}
 * and {@code educationSystem} associations in a single query to avoid
 * additional round-trips when building {@link SchoolContextData}.
 *
 * <p>The resolved value is cached for the duration of the HTTP request,
 * so repeated calls to {@link #getCurrent()} do not re-execute the
 * resolution logic.
 */
@Component
@Scope(scopeName = WebApplicationContext.SCOPE_REQUEST,
       proxyMode = ScopedProxyMode.TARGET_CLASS)
public class RequestSchoolContext implements SchoolContext {

    private static final Logger log = LoggerFactory.getLogger(RequestSchoolContext.class);

    private final HttpServletRequest request;
    private final SchoolRepository schoolRepository;
    private final TeacherProfileRepository teacherProfileRepository;
    private final StudentProfileRepository studentProfileRepository;

    private Optional<SchoolContextData> cached;

    public RequestSchoolContext(HttpServletRequest request,
                                SchoolRepository schoolRepository,
                                TeacherProfileRepository teacherProfileRepository,
                                StudentProfileRepository studentProfileRepository) {
        this.request = request;
        this.schoolRepository = schoolRepository;
        this.teacherProfileRepository = teacherProfileRepository;
        this.studentProfileRepository = studentProfileRepository;
    }

    @Override
    public boolean hasCurrent() {
        return getCurrent().isPresent();
    }

    @Override
    public Optional<SchoolContextData> getCurrent() {
        if (cached == null) {
            cached = resolve();
        }
        return cached;
    }

    private Optional<SchoolContextData> resolve() {
        Optional<SchoolContextData> fromHeader = resolveFromHeader();
        if (fromHeader.isPresent()) {
            return fromHeader;
        }

        return resolveFromProfile();
    }

    private Optional<SchoolContextData> resolveFromHeader() {
        String headerValue = (String) request.getAttribute(ContextAttributes.SCHOOL_ID_HEADER);
        if (headerValue == null || headerValue.isBlank()) {
            return Optional.empty();
        }
        try {
            Long schoolId = Long.parseLong(headerValue);
            return schoolRepository.findById(schoolId)
                .map(SchoolContextData::from);
        } catch (NumberFormatException e) {
            log.warn("Invalid X-School-Id header value: '{}'", headerValue);
            return Optional.empty();
        }
    }

    private Optional<SchoolContextData> resolveFromProfile() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return Optional.empty();
        }
        Object principal = auth.getPrincipal();
        if (!(principal instanceof CurrentUser currentUser)) {
            return Optional.empty();
        }
        Long userId = currentUser.userId();

        Optional<SchoolContextData> fromTeacher = teacherProfileRepository.findSchoolByUserId(userId)
            .map(SchoolContextData::from);
        if (fromTeacher.isPresent()) {
            return fromTeacher;
        }

        return studentProfileRepository.findSchoolByUserId(userId)
            .map(SchoolContextData::from);
    }
}
