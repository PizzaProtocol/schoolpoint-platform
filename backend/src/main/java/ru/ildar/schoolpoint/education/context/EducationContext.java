package ru.ildar.schoolpoint.education.context;

import java.util.Optional;

/**
 * Read-only interface for the current education system context.
 *
 * <p>Populated from the {@code X-Education-System} HTTP header
 * by {@link EducationContextFilter}. When no header is present
 * the context remains empty — services fall back to their
 * default behaviour (no system scoping).
 *
 * <p>Returns a value object ({@link EducationContextData})
 * rather than a JPA entity, keeping the context free of
 * persistence concerns.
 *
 * <p>Implementations are typically request-scoped and require
 * no additional synchronisation.
 *
 * @see RequestEducationContext
 * @see EducationContextFilter
 */
public interface EducationContext {

    boolean hasCurrent();

    Optional<EducationContextData> getCurrent();

    default EducationContextData requireCurrent() {
        return getCurrent()
            .orElseThrow(() -> new IllegalStateException("No education system context available"));
    }
}
