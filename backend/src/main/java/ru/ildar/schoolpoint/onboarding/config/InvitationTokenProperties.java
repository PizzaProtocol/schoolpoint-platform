package ru.ildar.schoolpoint.onboarding.config;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties(prefix = "schoolpoint.invitation.token")
public record InvitationTokenProperties(
        @NotBlank(message = "Invitation token secret must not be blank")
        String secret
) {}
