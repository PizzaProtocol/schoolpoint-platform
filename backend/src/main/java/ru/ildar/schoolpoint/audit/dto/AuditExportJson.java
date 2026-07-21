package ru.ildar.schoolpoint.audit.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;

import java.util.List;

/**
 * DTO экспорта аудита в JSON.
 *
 * <p>Содержит массив событий и метаданные.
 * Checksum вычисляется по сериализованному {@link #content}.
 */
public record AuditExportJson(
    @JsonProperty("exportedAt") String exportedAt,
    @JsonProperty("content") List<AuditEventEntity> content
) {}
