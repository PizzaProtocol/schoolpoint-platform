package ru.ildar.schoolpoint.education.context;

/**
 * Constants for request attribute keys used to pass the resolved
 * education system context between the servlet filter layer and
 * the request-scoped bean.
 *
 * <p>{@link EducationContextFilter} writes the resolved
 * {@link EducationContextData} into a request attribute.
 * {@link RequestEducationContext} reads it back when
 * downstream code calls {@link EducationContext#getCurrent()}.
 *
 * <p>This indirection exists because {@link EducationContextFilter}
 * runs before Spring's request scope is initialised — using
 * a request attribute avoids a {@code ScopeNotActiveException}.
 *
 * @see EducationContextFilter
 * @see RequestEducationContext
 */
public final class EducationContextAttributes {

    private EducationContextAttributes() {
    }

    /**
     * Request attribute key under which the current request's
     * resolved {@link EducationContextData} is stored.
     */
    public static final String CURRENT_EDUCATION_SYSTEM =
        EducationContextAttributes.class.getName() + ".CURRENT_EDUCATION_SYSTEM";
}
