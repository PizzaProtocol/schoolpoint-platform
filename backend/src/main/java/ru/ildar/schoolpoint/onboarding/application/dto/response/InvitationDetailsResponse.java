package ru.ildar.schoolpoint.onboarding.application.dto.response;

import ru.ildar.schoolpoint.onboarding.domain.model.InvitationMode;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationTargetRole;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationType;

import java.time.LocalDateTime;

public record InvitationDetailsResponse(
    InvitationType type,
    InvitationMode mode,
    InvitationTargetRole targetRole,
    String organizationName,
    String inviterName,
    LocalDateTime expiresAt,
    Integer trialDurationDays,
    boolean isValid
) {}
