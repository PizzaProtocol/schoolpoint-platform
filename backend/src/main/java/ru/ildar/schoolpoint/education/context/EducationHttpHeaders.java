package ru.ildar.schoolpoint.education.context;

/**
 * HTTP header names shared between backend and frontend for
 * the education system feature.
 */
public final class EducationHttpHeaders {

    /**
     * Identifies the active education system for the current request.
     * Value is the system code (e.g. {@code RUSSIA}, {@code IB}).
     *
     * <p>Frontend sets this header on every API request from
     * the user's stored preference. Backend reads it in
     * {@link EducationContextFilter} to populate
     * {@link EducationContext}.
     */
    public static final String X_EDUCATION_SYSTEM = "X-Education-System";

    private EducationHttpHeaders() {
    }
}
