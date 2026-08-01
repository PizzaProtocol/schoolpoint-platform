package ru.ildar.schoolpoint.approval.exception;

/**
 * Error codes for the Approval module.
 * Used by exception classes and the {@code ErrorRegistry} for API error responses.
 */
public final class ApprovalErrorCodes {

    /**
     * The requested status transition is not allowed from the current status
     * (e.g., approving a request that is not in IN_REVIEW).
     */
    public static final String ILLEGAL_TRANSITION = "APPROVAL_ILLEGAL_TRANSITION";

    /**
     * The approval request handler failed to execute the approved operation
     * (e.g., payload deserialization error, target resource not found).
     */
    public static final String EXECUTION_FAILED = "APPROVAL_EXECUTION_ERROR";

    /**
     * No handler was found for the given resource type and operation combination.
     */
    public static final String HANDLER_NOT_FOUND = "APPROVAL_HANDLER_NOT_FOUND";

    /**
     * The request payload could not be parsed or validated.
     */
    public static final String INVALID_PAYLOAD = "APPROVAL_INVALID_PAYLOAD";

    /**
     * The approval request has already been implemented.
     */
    public static final String ALREADY_IMPLEMENTED = "APPROVAL_ALREADY_IMPLEMENTED";

    /**
     * A duplicate approval request already exists for the same resource and operation.
     */
    public static final String DUPLICATE_REQUEST = "APPROVAL_DUPLICATE_REQUEST";

    private ApprovalErrorCodes() {
    }
}
