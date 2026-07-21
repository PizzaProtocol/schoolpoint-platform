package ru.ildar.schoolpoint.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

import java.util.List;

@Validated
@ConfigurationProperties(prefix = "app.i18n")
public record I18nProperties(
        @DefaultValue("EN") String defaultLanguage,
        @DefaultValue({"EN", "RU"}) List<String> supported
) {}
