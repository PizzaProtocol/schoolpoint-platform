package ru.ildar.schoolpoint.user.exception;

import ru.ildar.schoolpoint.common.exception.BaseException;

/**
 * Thrown when attempting to delete the last {@code SYSTEM_ADMIN} account.
 *
 * <p>This enforces the business invariant that the system must always have at least
 * one non-deleted SYSTEM_ADMIN to manage the platform. Deleting the final
 * SYSTEM_ADMIN would leave the platform in an unmanaged state.
 *
 * <p>{@code ADMINISTRATOR} accounts are <b>not</b> protected by this exception.
 * Only the last {@code SYSTEM_ADMIN} cannot be deleted.
 */
public class CannotDeleteLastSystemAdminException extends BaseException {

    public CannotDeleteLastSystemAdminException(String message) {
        super(message, "CANNOT_DELETE_LAST_SYSTEM_ADMIN");
    }

    public CannotDeleteLastSystemAdminException() {
        super(
            "Cannot delete the last SYSTEM_ADMIN account. The system must have at least one SYSTEM_ADMIN.",
            "CANNOT_DELETE_LAST_SYSTEM_ADMIN"
        );
    }
}