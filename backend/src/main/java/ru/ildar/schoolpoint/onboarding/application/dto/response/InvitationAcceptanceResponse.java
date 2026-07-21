package ru.ildar.schoolpoint.onboarding.application.dto.response;

import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;

/**
 * Invitation acceptance response.
 */
public record InvitationAcceptanceResponse(
    Long userId,
    String username,
    String displayName,
    String accessToken,
    String tokenType,
    Long expiresIn,
    Long organizationId,
    String organizationName,
    MembershipRole role
) {}
