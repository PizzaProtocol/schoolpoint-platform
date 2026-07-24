package ru.ildar.schoolpoint.education.context;

import ru.ildar.schoolpoint.common.exception.BaseException;

/**
 * Thrown when a service requires an education system but none was resolved.
 *
 * <p>This replaces the generic {@link ru.ildar.schoolpoint.common.exception.BusinessException}
 * for education-system-missing scenarios, allowing callers to catch
 * this specific case without matching on message strings.
 *
 * <p>Handled by {@link ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler}
 * and mapped to an HTTP 400 Bad Request response.
 *
 * @see EducationSystemResolver#require(Long, String)
 * @see EducationSystemResolver#requireEntity(Long, String)
 */
public class EducationSystemRequiredException extends BaseException {

    public static final String ERROR_CODE = "EDUCATION_SYSTEM_REQUIRED";

    public EducationSystemRequiredException() {
        super("Education system is required", ERROR_CODE);
    }

    public EducationSystemRequiredException(String message) {
        super(message, ERROR_CODE);
    }
}
