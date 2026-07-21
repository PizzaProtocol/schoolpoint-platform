package ru.ildar.schoolpoint.audit.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.dto.AuditExportJson;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;
import ru.ildar.schoolpoint.audit.exception.AuditExportException;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Сериализация записей аудита в JSON с checksum.
 *
 * <p>Формат на выходе:
 * <pre>{@code
 * {
 *   "checksum": "sha256(content)",
 *   "exportedAt": "...",
 *   "content": [ ... ]
 * }
 * }</pre>
 *
 * <p>Checksum вычисляется по сериализованному массиву {@code content},
 * что позволяет проверить целостность массива независимо от метаданных.
 */
@Component
public class JsonAuditExporter {

    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final ChecksumService checksumService;

    public JsonAuditExporter(ObjectMapper objectMapper,
                              Clock clock,
                              ChecksumService checksumService) {
        this.objectMapper = objectMapper;
        this.clock = clock;
        this.checksumService = checksumService;
    }

    public byte[] export(List<AuditEventEntity> events) {
        String exportedAt = clock.instant().toString();

        AuditExportJson dto = new AuditExportJson(exportedAt, events);
        String contentJson;
        try {
            contentJson = objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(dto);
        } catch (JsonProcessingException e) {
            throw new AuditExportException("Failed to serialize audit events to JSON", e);
        }

        String checksum = checksumService.sha256(contentJson.getBytes(StandardCharsets.UTF_8));

        Map<String, Object> wrapper = new LinkedHashMap<>();
        wrapper.put("checksum", checksum);
        wrapper.put("exportedAt", exportedAt);
        wrapper.put("content", events);

        try {
            return objectMapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(wrapper);
        } catch (JsonProcessingException e) {
            throw new AuditExportException("Failed to serialize export wrapper", e);
        }
    }
}
