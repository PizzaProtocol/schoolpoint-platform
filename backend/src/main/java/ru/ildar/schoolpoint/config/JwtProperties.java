package ru.ildar.schoolpoint.config;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

import java.time.Duration;

@Validated
@ConfigurationProperties(prefix = "security.jwt")
public record JwtProperties(

        @NotBlank(message = "JWT secret must not be blank")
        String secret,

        @NotNull(message = "JWT expiration must not be null")
        Duration expiration,

        @NotBlank(message = "JWT issuer must not be blank")
        String issuer,

        @NotBlank(message = "JWT audience must not be blank")
        String audience,

        @DefaultValue("SchoolPoint")
        String tokenType,

        @DefaultValue("30")
        int clockSkewSeconds
) {
}
