package ru.ildar.schoolpoint.config;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@ConfigurationProperties(prefix = "schoolpoint.security")
@Validated
public record SecurityProperties(
    @Min(1) @Max(100_000)
    int batchInvalidationThreshold
) {}
