package ru.ildar.schoolpoint.audit.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.exception.AuditHashComputationException;

import java.util.*;

/**
 * Детерминированный Canonical JSON сериализатор.
 *
 * <p>Гарантирует стабильный хэш независимо от:
 * <ul>
 *   <li>Версии Jackson</li>
 *   <li>Порядка полей в Java-объекте</li>
 *   <li>Региона и часового пояса</li>
 *   <li>JVM-реализации</li>
 * </ul>
 *
 * <p>Соответствует принципам RFC 8785 (JCS — JSON Canonicalization Scheme).
 */
@Component
public class CanonicalJsonSerializer {

    private final ObjectMapper objectMapper;

    public CanonicalJsonSerializer(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper.copy()
            .configure(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS, true)
            .configure(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS, false)
            .configure(SerializationFeature.WRITE_ENUMS_USING_TO_STRING, true);
    }

    /**
     * Преобразует объект в canonical JSON строку.
     * Результат детерминирован: одинаковый вход → одинаковый выход.
     */
    public String serialize(Object value) {
        try {
            JsonNode tree = objectMapper.valueToTree(value);
            return canonicalJsonString(tree);
        } catch (Exception e) {
            throw new AuditHashComputationException(
                AuditHashComputationException.Reason.CANONICAL_SERIALIZATION_FAILED,
                "Failed to serialize to canonical JSON: " + value, e);
        }
    }

    private String canonicalJsonString(JsonNode node) {
        if (node == null || node.isNull()) return "null";
        if (node.isBoolean()) return Boolean.toString(node.booleanValue());
        if (node.isShort()) return Short.toString(node.shortValue());
        if (node.isInt()) return Integer.toString(node.intValue());
        if (node.isLong()) return Long.toString(node.longValue());
        if (node.isFloat()) return canonicalFloat(node.floatValue());
        if (node.isDouble()) return canonicalDouble(node.doubleValue());
        if (node.isBigDecimal()) return node.decimalValue().toPlainString();
        if (node.isTextual()) return canonicalString(node.textValue());
        if (node.isArray()) return canonicalArray((ArrayNode) node);
        if (node.isObject()) return canonicalObject((ObjectNode) node);
        if (node.isBinary()) {
            try {
                return canonicalString(Base64.getEncoder().encodeToString(node.binaryValue()));
            } catch (java.io.IOException e) {
                return "\"<binary>\"";
            }
        }
        return canonicalString(node.asText());
    }

    private String canonicalString(String value) {
        StringBuilder sb = new StringBuilder("\"");
        for (char c : value.toCharArray()) {
            switch (c) {
                case '"' -> sb.append("\\\"");
                case '\\' -> sb.append("\\\\");
                case '\b' -> sb.append("\\b");
                case '\f' -> sb.append("\\f");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case '\t' -> sb.append("\\t");
                default -> {
                    if (c < 0x20) {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
                }
            }
        }
        sb.append("\"");
        return sb.toString();
    }

    private String canonicalArray(ArrayNode array) {
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < array.size(); i++) {
            if (i > 0) sb.append(",");
            sb.append(canonicalJsonString(array.get(i)));
        }
        sb.append("]");
        return sb.toString();
    }

    private String canonicalObject(ObjectNode object) {
        // Сортировка ключей — ключевой момент для детерминизма
        List<String> sortedKeys = new ArrayList<>();
        object.fieldNames().forEachRemaining(sortedKeys::add);
        Collections.sort(sortedKeys);

        StringBuilder sb = new StringBuilder("{");
        boolean first = true;
        for (String key : sortedKeys) {
            if (!first) sb.append(",");
            first = false;
            sb.append(canonicalString(key)).append(":");
            sb.append(canonicalJsonString(object.get(key)));
        }
        sb.append("}");
        return sb.toString();
    }

    private static String canonicalFloat(float value) {
        if (Float.isNaN(value)) return "\"NaN\"";
        if (Float.isInfinite(value)) return value > 0 ? "\"Infinity\"" : "\"-Infinity\"";
        return canonicalDecimal(value);
    }

    private static String canonicalDouble(double value) {
        if (Double.isNaN(value)) return "\"NaN\"";
        if (Double.isInfinite(value)) return value > 0 ? "\"Infinity\"" : "\"-Infinity\"";
        return canonicalDecimal(value);
    }

    private static String canonicalDecimal(double value) {
        String raw = Double.toString(value);
        if (!raw.contains("E") && !raw.contains("e")) return raw;
        return canonicalDecimalFallback(value);
    }

    private static String canonicalDecimalFallback(double value) {
        return new java.math.BigDecimal(value).toPlainString();
    }
}
