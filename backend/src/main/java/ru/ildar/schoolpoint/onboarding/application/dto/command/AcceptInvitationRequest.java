package ru.ildar.schoolpoint.onboarding.application.dto.command;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AcceptInvitationRequest(
    @NotBlank @Size(min = 6, max = 100) String password,
    @NotBlank @Size(min = 2, max = 50) String displayName,
    String avatarUrl
) {}