package ru.ildar.schoolpoint.approval.exception;

import ru.ildar.schoolpoint.common.exception.BaseException;

/**
 * Thrown when an approved approval request fails during execution by its handler.
 *
 * <p>This exception wraps the underlying cause (e.g., deserialization failure,
 * target resource not found) and carries the {@link ApprovalErrorCodes#EXECUTION_FAILED}
 * error code for the global error handler.
 *
 * <p>The requesting entity is left in APPROVED status with the error recorded
 * via {@code recordFailedAttempt()} so that a retry can be attempted.
 */
public class ApprovalExecutionException extends BaseException {

    public ApprovalExecutionException(String message) {
        super(message, ApprovalErrorCodes.EXECUTION_FAILED);
    }

    public ApprovalExecutionException(String message, Throwable cause) {
        super(message, ApprovalErrorCodes.EXECUTION_FAILED, cause);
    }
}
