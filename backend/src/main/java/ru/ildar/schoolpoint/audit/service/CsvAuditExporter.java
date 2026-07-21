package ru.ildar.schoolpoint.audit.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;
import ru.ildar.schoolpoint.audit.exception.AuditExportException;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * Сериализация записей аудита в CSV.
 *
 * <p>Потоковая запись через {@link PrintWriter}.
 * Одна строка — одна запись аудита.
 */
@Component
public class CsvAuditExporter {

    private static final List<String> COLUMNS = List.of(
        "id", "eventId", "occurredAt", "category", "eventType", "result", "riskLevel",
        "actorId", "actorUsername", "actorDisplayName", "actorType",
        "resourceType", "targetType", "targetId", "targetCode", "targetName",
        "correlationId", "ipAddress", "userAgent"
    );

    private static final String HEADER = String.join(",", COLUMNS);

    private static final int COLUMN_COUNT = COLUMNS.size();

    /**
     * Сериализует записи в CSV (header + строки).
     * Без checksum-строки — она добавляется координатором.
     */
    public byte[] export(List<AuditEventEntity> events) {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (PrintWriter writer = new PrintWriter(new OutputStreamWriter(baos, StandardCharsets.UTF_8))) {
            writer.println(HEADER);

            String[] columns = new String[COLUMN_COUNT];
            for (AuditEventEntity e : events) {
                toRow(columns, e);
                writer.println(String.join(",", columns));
            }
        }
        return baos.toByteArray();
    }

    /**
     * Собирает итоговый файл: CSV-содержимое + checksum-строка.
     */
    public static byte[] withChecksumLine(byte[] csvContent, String checksumLine) {
        byte[] checksum = checksumLine.getBytes(StandardCharsets.UTF_8);
        ByteArrayOutputStream result = new ByteArrayOutputStream(csvContent.length + checksum.length + 1);
        try {
            result.write(csvContent);
            if (csvContent.length > 0 && csvContent[csvContent.length - 1] != '\n') {
                result.write('\n');
            }
            result.write(checksum);
        } catch (IOException ex) {
            throw new AuditExportException("Failed to append checksum to CSV", ex);
        }
        return result.toByteArray();
    }

    private static void toRow(String[] columns, AuditEventEntity e) {
        columns[0] = escape(toStr(e.getId()));
        columns[1] = escape(toStr(e.getEventId()));
        columns[2] = escape(toStr(e.getOccurredAt()));
        columns[3] = escape(toStr(e.getCategory()));
        columns[4] = escape(toStr(e.getEventType()));
        columns[5] = escape(toStr(e.getResult()));
        columns[6] = escape(toStr(e.getRiskLevel()));
        columns[7] = escape(toStr(e.getActorId()));
        columns[8] = escape(e.getActorUsername());
        columns[9] = escape(e.getActorDisplayName());
        columns[10] = escape(toStr(e.getActorType()));
        columns[11] = escape(toStr(e.getResourceType()));
        columns[12] = escape(e.getTargetType());
        columns[13] = escape(e.getTargetId());
        columns[14] = escape(e.getTargetCode());
        columns[15] = escape(e.getTargetName());
        columns[16] = escape(e.getCorrelationId());
        columns[17] = escape(e.getIpAddress());
        columns[18] = escape(e.getUserAgent());
    }

    private static String escape(String value) {
        if (value == null) return "";
        if (value.indexOf(',') >= 0 || value.indexOf('"') >= 0
            || value.indexOf('\n') >= 0 || value.indexOf('\r') >= 0) {
            return "\"" + value.replace("\"", "\"\"") + "\"";
        }
        return value;
    }

    static String checksumLine(String checksum) {
        return "# SHA-256:" + checksum;
    }

    private static String toStr(Object v) {
        return v != null ? String.valueOf(v) : "";
    }
}
