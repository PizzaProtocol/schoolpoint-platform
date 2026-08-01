package ru.ildar.schoolpoint.approval.exception;

import ru.ildar.schoolpoint.approval.enums.ApprovalAction;
import ru.ildar.schoolpoint.approval.enums.ApprovalStatus;
import ru.ildar.schoolpoint.common.exception.BusinessException;

/**
 * Thrown when an approval workflow transition is attempted from a status that
 * does not allow the requested action.
 *
 * <p>For example, attempting to {@code APPROVE} a request that is in {@code DRAFT}
 * status will produce: {@code "Cannot APPROVE from DRAFT: transition not allowed"}.
 *
 * <p>Carries the {@link ApprovalErrorCodes#ILLEGAL_TRANSITION} error code via
 * its {@link BusinessException} superclass.
 */
public class IllegalTransitionException extends BusinessException {

    public IllegalTransitionException(ApprovalStatus current, ApprovalAction action) {
        super(buildMessage(current, action), ApprovalErrorCodes.ILLEGAL_TRANSITION);
    }

    /**
     * Used by {@link ApprovalRequestEntity#assertStatus} when an entity-level
     * invariant check fails during a state mutation call.
     *
     * @param current   the actual status of the entity
     * @param action    description of the attempted operation (e.g. "submit")
     * @param expected  the required status for the operation
     */
    public IllegalTransitionException(ApprovalStatus current, String action, ApprovalStatus expected) {
        super("Cannot " + action + ": expected " + expected + " but was " + current,
                ApprovalErrorCodes.ILLEGAL_TRANSITION);
    }

    private static String buildMessage(ApprovalStatus current, ApprovalAction action) {
        return "Cannot " + action + " from " + current + ": transition not allowed";
    }
}
