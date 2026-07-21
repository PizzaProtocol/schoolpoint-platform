package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * Fallback-реализация {@link AuditDetails} для:
 * <ul>
 *   <li>исторических записей аудита (V49 миграция), не содержащих поле {@code schema};</li>
 *   <li>записей с неизвестным значением {@code schema}.</li>
 * </ul>
 *
 * <p>Используется как {@code defaultImpl} в {@code @JsonTypeInfo} на {@link AuditDetails}.
 * При десериализации JSON без поля {@code schema} (или с неизвестным {@code schema})
 * Jackson направляет десериализацию в этот класс.
 *
 * <p>{@link #schema()} гарантированно возвращает {@link #SCHEMA} даже если поле
 * отсутствовало в исходном JSON — это обеспечивает самосогласованность модели.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record StringAuditDetails(
    @JsonProperty("schema") String schema,
    @JsonProperty("message") String message
) implements AuditDetails {

    public static final String SCHEMA = "legacy_string@1";

    @JsonCreator
    public StringAuditDetails {
    }

    /**
     * Создаёт запись с указанным сообщением и schema = {@link #SCHEMA}.
     */
    public StringAuditDetails(String message) {
        this(SCHEMA, message);
    }

    /**
     * Возвращает {@link #SCHEMA} если поле schema отсутствовало в JSON.
     * Это гарантирует, что даже у legacy-записей schema() не возвращает null.
     */
    @Override
    public String schema() {
        return schema == null ? SCHEMA : schema;
    }
}
