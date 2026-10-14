package ru.ildar.schoolpoint.media.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

import java.time.Duration;

/**
 * Конфигурация reference-aware GC для MediaAsset (Phase 5.4).
 * <p>
 * Безопасность по умолчанию: {@code dry-run=true} — первый production-запуск
 * только отчитывается, удаление включается явным {@code dry-run=false}
 * после инспекции отчёта.
 */
@Validated
@ConfigurationProperties(prefix = "schoolpoint.media.gc")
public record MediaGcProperties(
        @DefaultValue("true") boolean enabled,
        @DefaultValue("true") boolean dryRun,
        @DefaultValue("30d") Duration gracePeriod,
        @DefaultValue("500") int batchSize,
        @DefaultValue("0 0 4 * * ?") String cron
) {}
