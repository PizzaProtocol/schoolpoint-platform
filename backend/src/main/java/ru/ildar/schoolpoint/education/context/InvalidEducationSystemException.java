package ru.ildar.schoolpoint.education.context;

import ru.ildar.schoolpoint.common.exception.BaseException;

/**
 * Thrown when the {@code X-Education-System} header contains a value
 * that does not match any active education system in the database.
 *
 * <p>Handled by {@link ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler}
 * and mapped to an HTTP 400 Bad Request response.
 *
 * @see EducationContextFilter
 * @see EducationSystemLookupService
 */
public class InvalidEducationSystemException extends BaseException {

    public static final String ERROR_CODE = "EDUCATION_SYSTEM_NOT_FOUND";

    public InvalidEducationSystemException(String message) {
        super(message, ERROR_CODE);
    }
}
