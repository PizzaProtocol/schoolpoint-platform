package ru.ildar.schoolpoint.audit.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;
import ru.ildar.schoolpoint.audit.model.AuditEventCategory;

import java.time.Duration;
import java.util.Map;

@Validated
@ConfigurationProperties(prefix = "audit")
public record AuditProperties(
    @DefaultValue("200") int maxPageSize,
    @DefaultValue("100000") int exportMax,
    @DefaultValue("true") boolean retentionScanEnabled,
    @DefaultValue("1000") int retentionScanBatchSize,
    Map<AuditEventCategory, Duration> retentionPeriods
) {}
