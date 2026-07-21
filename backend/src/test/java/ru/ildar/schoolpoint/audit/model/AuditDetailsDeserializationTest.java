package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты десериализации AuditDetails из различных форматов JSON.
 *
 * <p>Покрывает:
 * <ul>
 *   <li>Старый формат V49: {@code {"message": "..."}} (без schema)</li>
 *   <li>Новый ContentDetails: {@code {"schema": "content@1", ...}}</li>
 *   <li>Новый ErrorAuditDetails: {@code {"schema": "error@1", ...}}</li>
 *   <li>Неизвестная schema: {@code {"schema": "unknown@999"}}</li>
 *   <li>Пустой объект: {@code {}}</li>
 * </ul>
 *
 * <p><b>Решение об unknown schema:</b>
 * Неизвестная schema преобразуется в {@link StringAuditDetails}, а не вызывает ошибку.
 * Это осознанный компромисс: потеря семантики конкретного подтипа менее критична,
 * чем HTTP 500 для всего журнала аудита при появлении нового, ещё не зарегистрированного
 * подтипа AuditDetails.
 */
class AuditDetailsDeserializationTest {

    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = JsonMapper.builder()
            .addModule(new JavaTimeModule())
            .build();
    }

    // ──────────────────────────────────────────────
    // Старый V49-формат (без schema)
    // ──────────────────────────────────────────────

    @Test
    void deserializeOldV49Format_normalizesSchema() throws Exception {
        String json = """
            {"message": "User created"}
            """;

        AuditDetails result = objectMapper.readValue(json, AuditDetails.class);

        assertNotNull(result);
        assertInstanceOf(StringAuditDetails.class, result);
        assertEquals(StringAuditDetails.SCHEMA, result.schema(),
            "schema() must never return null — StringAuditDetails normalizes to legacy_string@1");
        assertEquals("User created", ((StringAuditDetails) result).message());
    }

    @Test
    void deserializeOldV49Format_emptyMessage() throws Exception {
        String json = """
            {"message": ""}
            """;

        AuditDetails result = objectMapper.readValue(json, AuditDetails.class);

        assertNotNull(result);
        assertInstanceOf(StringAuditDetails.class, result);
        assertEquals(StringAuditDetails.SCHEMA, result.schema());
    }

    // ──────────────────────────────────────────────
    // Новые форматы (с known schema)
    // ──────────────────────────────────────────────

    @Test
    void deserializeContentDetails() throws Exception {
        String json = """
            {"schema": "content@1", "entityType": "SUBJECT", "entityId": "5", "entityName": "Math", "action": "CREATED"}
            """;

        AuditDetails result = objectMapper.readValue(json, AuditDetails.class);

        assertNotNull(result);
        assertInstanceOf(ContentDetails.class, result);
        assertEquals("content@1", result.schema());
    }

    @Test
    void deserializeErrorAuditDetails() throws Exception {
        String json = """
            {"schema": "error@1", "reason": "Category already exists", "exceptionType": "DuplicateException", "technicalDetails": "java.lang.Exception: fail"}
            """;

        AuditDetails result = objectMapper.readValue(json, AuditDetails.class);

        assertNotNull(result);
        assertInstanceOf(ErrorAuditDetails.class, result);
        assertEquals("error@1", result.schema());
    }

    @Test
    void deserializeAuthenticationDetails() throws Exception {
        String json = """
            {"schema": "authentication@1", "username": "admin", "ipAddress": "127.0.0.1"}
            """;

        AuditDetails result = objectMapper.readValue(json, AuditDetails.class);

        assertNotNull(result);
        assertInstanceOf(AuthenticationDetails.class, result);
        assertEquals("authentication@1", result.schema());
    }

    @Test
    void deserializeUserManagementDetails() throws Exception {
        String json = """
            {"schema": "user_management@1", "userId": 1, "username": "admin", "action": "CREATED"}
            """;

        AuditDetails result = objectMapper.readValue(json, AuditDetails.class);

        assertNotNull(result);
        assertInstanceOf(UserManagementDetails.class, result);
        assertEquals("user_management@1", result.schema());
    }

    @Test
    void deserializeSecurityDetails() throws Exception {
        String json = """
            {"schema": "security@1", "entityType": "USER", "entityId": "10", "action": "ROLE_ASSIGNED", "role": "TEACHER"}
            """;

        AuditDetails result = objectMapper.readValue(json, AuditDetails.class);

        assertNotNull(result);
        assertInstanceOf(SecurityDetails.class, result);
        assertEquals("security@1", result.schema());
    }

    @Test
    void deserializeSystemHealthDetails() throws Exception {
        String json = """
            {"schema": "system_health@1", "healthStatus": "WARNING", "message": "DB slow"}
            """;

        AuditDetails result = objectMapper.readValue(json, AuditDetails.class);

        assertNotNull(result);
        assertInstanceOf(SystemHealthDetails.class, result);
        assertEquals("system_health@1", result.schema());
    }

    // ──────────────────────────────────────────────
    // Fallback: неизвестная/отсутствующая schema
    // ──────────────────────────────────────────────

    @Test
    void deserializeUnknownSchema_fallsBackToStringAuditDetails() throws Exception {
        String json = """
            {"schema": "unknown@999", "someField": "value"}
            """;

        AuditDetails result = objectMapper.readValue(json, AuditDetails.class);

        assertNotNull(result);
        assertInstanceOf(StringAuditDetails.class, result);
        assertEquals(StringAuditDetails.SCHEMA, result.schema(),
            "Unknown schema falls back to StringAuditDetails — "
            + "graceful degradation over HTTP 500");
    }

    @Test
    void deserializeEmptyObject_fallsBackToStringAuditDetails() throws Exception {
        String json = "{}";

        AuditDetails result = objectMapper.readValue(json, AuditDetails.class);

        assertNotNull(result);
        assertInstanceOf(StringAuditDetails.class, result);
        assertEquals(StringAuditDetails.SCHEMA, result.schema());
    }

    @Test
    void deserializeWithExtraFields_ignoredByStringAuditDetails() throws Exception {
        String json = """
            {"message": "Role changed", "extraField": "should be ignored", "anotherOne": 42}
            """;

        AuditDetails result = objectMapper.readValue(json, AuditDetails.class);

        assertNotNull(result);
        assertInstanceOf(StringAuditDetails.class, result);
        assertEquals(StringAuditDetails.SCHEMA, result.schema());
        assertEquals("Role changed", ((StringAuditDetails) result).message());
    }

    @Test
    void deserializeExplicitLegacyString() throws Exception {
        String json = """
            {"schema": "legacy_string@1", "message": "Explicit legacy"}
            """;

        AuditDetails result = objectMapper.readValue(json, AuditDetails.class);

        assertNotNull(result);
        assertInstanceOf(StringAuditDetails.class, result);
        assertEquals("legacy_string@1", result.schema());
    }

    // ──────────────────────────────────────────────
    // Null
    // ──────────────────────────────────────────────

    @Test
    void deserializeNull() throws Exception {
        AuditDetails result = objectMapper.readValue("null", AuditDetails.class);
        assertNull(result);
    }
}
