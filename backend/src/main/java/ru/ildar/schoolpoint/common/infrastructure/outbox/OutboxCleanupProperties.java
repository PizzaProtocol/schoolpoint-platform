package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties(prefix = "outbox.cleanup")
public record OutboxCleanupProperties(
        @DefaultValue("7") int processedRetentionDays,
        @DefaultValue("30") int deadRetentionDays,
        @DefaultValue("1000") int batchSize,
        @DefaultValue("10000") long pollIntervalMs
) {}
