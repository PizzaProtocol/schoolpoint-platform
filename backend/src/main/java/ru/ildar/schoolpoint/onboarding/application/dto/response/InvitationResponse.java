package ru.ildar.schoolpoint.onboarding.application.dto.response;

import ru.ildar.schoolpoint.onboarding.domain.model.InvitationStatus;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationType;

import java.time.Instant;
import java.time.LocalDateTime;

/**
 * Invitation response.
 */
public record InvitationResponse(
    Long id,
    String email,
    InvitationType type,
    Long organizationId,
    String organizationName,
    InvitationStatus status,
    Instant createdAt,
    LocalDateTime expiresAt,
    String message
) {}
