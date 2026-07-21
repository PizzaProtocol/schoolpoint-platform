package ru.ildar.schoolpoint.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties(prefix = "app.swagger")
public record SwaggerProperties(
    @DefaultValue("false") boolean enabled
) {}
