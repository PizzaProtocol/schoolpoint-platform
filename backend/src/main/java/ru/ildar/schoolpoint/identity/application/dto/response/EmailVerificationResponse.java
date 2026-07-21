package ru.ildar.schoolpoint.identity.application.dto.response;

/**
 * Email verification response.
 */
public record EmailVerificationResponse(
    boolean success,
    String message
) {}
