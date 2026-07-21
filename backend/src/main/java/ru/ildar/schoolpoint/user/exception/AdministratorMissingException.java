package ru.ildar.schoolpoint.user.exception;

import ru.ildar.schoolpoint.common.exception.BaseException;

/**
 * Exception thrown when the system has no active administrators.
 *
 * <p>This exception enforces the critical business invariant:
 * "The system must always have at least one non-deleted administrator."
 *
 * <p>A non-deleted administrator is defined as any user with the ADMIN role
 * and a status other than DELETED. This includes:
 * <ul>
 *   <li>ACTIVE - Fully operational administrator</li>
 *   <li>BLOCKED - Temporarily suspended but still counts as an administrator</li>
 *   <li>PENDING_EMAIL_VERIFICATION - New admin awaiting email verification</li>
 * </ul>
 *
 * <p>DELETED administrators are excluded because they have been soft-deleted
 * and are no longer operational in the system.
 *
 * <p>This exception is thrown in scenarios where the system requires at least
 * one administrator to function correctly, such as:
 * <ul>
 *   <li>Application startup validation</li>
 *   <li>Setup completion checks</li>
 *   <li>Bootstrap initialization</li>
 *   <li>Any operation that assumes admin presence</li>
 * </ul>
 *
 * <p>See {@link CannotDeleteLastSystemAdminException} for the related exception
 * thrown when attempting to delete the last administrator.
 */
public class AdministratorMissingException extends BaseException {

    public AdministratorMissingException(String message) {
        super(message, "ADMINISTRATOR_MISSING");
    }

    public AdministratorMissingException() {
        super("System has no active administrators. At least one non-deleted administrator is required.", "ADMINISTRATOR_MISSING");
    }
}
