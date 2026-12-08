package ru.ildar.schoolpoint.onboarding.application.dto.response;

import ru.ildar.schoolpoint.onboarding.domain.model.InvitationMode;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationStatus;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationTargetRole;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationType;

import java.time.Instant;
import java.time.LocalDateTime;

/**
 * Invitation response.
 * <p>The {@code token} field is populated only at invitation creation time and contains the
 * raw (plain) token that must be transmitted to the invitee. For list queries it is {@code null}.
 */
public record InvitationResponse(
    Long id,
    String email,
    InvitationType type,
    InvitationMode mode,
    InvitationTargetRole targetRole,
    Long organizationId,
    String organizationName,
    InvitationStatus status,
    Instant createdAt,
    LocalDateTime expiresAt,
    Integer trialDurationDays,
    Integer maxUsages,
    Integer currentUsages,
    String message,
    String token
) {}
