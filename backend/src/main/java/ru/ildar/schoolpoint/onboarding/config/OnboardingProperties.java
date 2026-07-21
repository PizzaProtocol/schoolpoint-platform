package ru.ildar.schoolpoint.onboarding.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties(prefix = "schoolpoint.onboarding")
public record OnboardingProperties(
        @DefaultValue("3") int completionThreshold,
        @DefaultValue("50") int bonusXp,
        @DefaultValue("FIRST_STEPS") String achievementCode,
        @DefaultValue("NOVICE") String titleCode,
        @DefaultValue("1") Long defaultOrganizationId,
        @DefaultValue("50") int starterXp
) {}
