package ru.ildar.schoolpoint.onboarding.application.dto.response;

import ru.ildar.schoolpoint.onboarding.domain.model.InvitationType;

import java.time.LocalDateTime;

public record InvitationDetailsResponse(
    InvitationType type,
    String organizationName,
    String inviterName,
    LocalDateTime expiresAt,
    boolean isValid
) {}