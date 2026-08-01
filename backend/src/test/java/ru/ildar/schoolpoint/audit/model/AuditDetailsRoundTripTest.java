package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Round-trip тесты полиморфной (де)сериализации AuditDetails.
 *
 * <p>Каждый тест: создать объект → serialize → JSON → deserialize → проверить равенство.
 * Покрывает все 10 зарегистрированных реализаций {@link AuditDetails}.
 */
class AuditDetailsRoundTripTest {

    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = JsonMapper.builder()
            .addModule(new JavaTimeModule())
            .build();
    }

    // ──────────────────────────────────────────────
    // StringAuditDetails
    // ──────────────────────────────────────────────

    @Test
    void roundTrip_StringAuditDetails_compactConstructor() throws Exception {
        StringAuditDetails original = new StringAuditDetails("Hello");

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(StringAuditDetails.class, restored);
        assertEquals(StringAuditDetails.SCHEMA, restored.schema());
        assertEquals("Hello", ((StringAuditDetails) restored).message());
        assertEquals(original, restored);
    }

    @Test
    void roundTrip_StringAuditDetails_explicitSchema() throws Exception {
        StringAuditDetails original = new StringAuditDetails("legacy_string@1", "Explicit schema");

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(StringAuditDetails.class, restored);
        assertEquals("legacy_string@1", restored.schema());
        assertEquals(original, restored);
    }

    // ──────────────────────────────────────────────
    // ContentDetails
    // ──────────────────────────────────────────────

    @Test
    void roundTrip_ContentDetails_plain() throws Exception {
        ContentDetails original = ContentDetails.created("SUBJECT", "5", "Math");

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(ContentDetails.class, restored);
        assertEquals(original, restored);
    }

    @Test
    void roundTrip_ContentDetails_withChanges() throws Exception {
        ContentDetails original = ContentDetails.updated(
            "SUBJECT", "5", "Math",
            List.of(new ContentDetails.FieldChange("name", "OldName", "NewName"))
        );

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(ContentDetails.class, restored);
        assertEquals(original, restored);
    }

    @Test
    void roundTrip_ContentDetails_withSnapshot() throws Exception {
        ContentDetails original = ContentDetails.deleted(
            "SUBJECT", "5", "Math",
            Map.of("name", "Math", "code", "MATH01")
        );

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(ContentDetails.class, restored);
        assertEquals(original, restored);
    }

    // ──────────────────────────────────────────────
    // ErrorAuditDetails
    // ──────────────────────────────────────────────

    @Test
    void roundTrip_ErrorAuditDetails() throws Exception {
        ErrorAuditDetails original = new ErrorAuditDetails(
            "error@1", "Category already exists", "DuplicateException: ...",
            "DuplicateException", ErrorCode.DUPLICATE_ENTITY, "POST", "/api/v1/categories", 409, true, null
        );

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(ErrorAuditDetails.class, restored);
        assertEquals(original, restored);
    }

    // ──────────────────────────────────────────────
    // AuthenticationDetails
    // ──────────────────────────────────────────────

    @Test
    void roundTrip_AuthenticationDetails_success() throws Exception {
        AuthenticationDetails original = AuthenticationDetails.success("admin", "192.168.1.1");

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(AuthenticationDetails.class, restored);
        assertEquals(original, restored);
    }

    @Test
    void roundTrip_AuthenticationDetails_failure() throws Exception {
        AuthenticationDetails original = AuthenticationDetails.failure("admin", "192.168.1.1", "INVALID_PASSWORD");

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(AuthenticationDetails.class, restored);
        assertEquals(original, restored);
    }

    // ──────────────────────────────────────────────
    // UserManagementDetails
    // ──────────────────────────────────────────────

    @Test
    void roundTrip_UserManagementDetails_plain() throws Exception {
        UserManagementDetails original = UserManagementDetails.created(1L, "admin");

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(UserManagementDetails.class, restored);
        assertEquals(original, restored);
    }

    @Test
    void roundTrip_UserManagementDetails_withChangedFields() throws Exception {
        UserManagementDetails original = UserManagementDetails.updated(
            1L, "admin", Map.of("email", "new@test.com", "name", "Admin")
        );

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(UserManagementDetails.class, restored);
        assertEquals(original, restored);
    }

    // ──────────────────────────────────────────────
    // SecurityDetails
    // ──────────────────────────────────────────────

    @Test
    void roundTrip_SecurityDetails_roleAssigned() throws Exception {
        SecurityDetails original = SecurityDetails.roleAssigned("10", "user1", "TEACHER");

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(SecurityDetails.class, restored);
        assertEquals(original, restored);
    }

    @Test
    void roundTrip_SecurityDetails_permissionGranted() throws Exception {
        SecurityDetails original = SecurityDetails.permissionGranted(5L, "GRADE_MANAGE");

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(SecurityDetails.class, restored);
        assertEquals(original, restored);
    }

    // ──────────────────────────────────────────────
    // SystemHealthDetails
    // ──────────────────────────────────────────────

    @Test
    void roundTrip_SystemHealthDetails_warning() throws Exception {
        SystemHealthDetails original = SystemHealthDetails.warning("DB connection slow");

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(SystemHealthDetails.class, restored);
        assertEquals(original, restored);
    }

    @Test
    void roundTrip_SystemHealthDetails_critical() throws Exception {
        SystemHealthDetails original = SystemHealthDetails.critical("Out of memory");

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(SystemHealthDetails.class, restored);
        assertEquals(original, restored);
    }

    // ──────────────────────────────────────────────
    // PermissionDelta
    // ──────────────────────────────────────────────

    @Test
    void roundTrip_PermissionDelta() throws Exception {
        PermissionSnapshot ps1 = new PermissionSnapshot(1L, "GRADE_CREATE", "Grade Create",
            "Create grades", "Allows creating grades", false, null);
        PermissionSnapshot ps2 = new PermissionSnapshot(2L, "GRADE_DELETE", "Grade Delete",
            "Delete grades", "Allows deleting grades", false, null);

        PermissionDelta original = PermissionDelta.of(List.of(ps1), List.of(ps1, ps2));

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(PermissionDelta.class, restored);
        assertEquals(original, restored);
    }

    // ──────────────────────────────────────────────
    // RoleAssignmentDelta
    // ──────────────────────────────────────────────

    @Test
    void roundTrip_RoleAssignmentDelta() throws Exception {
        RoleAssignmentDelta original = RoleAssignmentDelta.of("STUDENT", "TEACHER");

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(RoleAssignmentDelta.class, restored);
        assertEquals(original, restored);
    }

    @Test
    void deserialize_oldRecord_onlyNewRole() throws Exception {
        String json = """
            {"schema":"role_assignment@1","newRole":"TEACHER"}
            """;

        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(RoleAssignmentDelta.class, restored);
        RoleAssignmentDelta delta = (RoleAssignmentDelta) restored;
        assertNull(delta.previousRole());
        assertEquals("TEACHER", delta.newRole());
    }

    @Test
    void deserialize_oldRecord_onlyPreviousRole() throws Exception {
        String json = """
            {"schema":"role_assignment@1","previousRole":"STUDENT"}
            """;

        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(RoleAssignmentDelta.class, restored);
        RoleAssignmentDelta delta = (RoleAssignmentDelta) restored;
        assertEquals("STUDENT", delta.previousRole());
        assertNull(delta.newRole());
    }

    @Test
    void deserialize_oldRecord_noRoles() throws Exception {
        String json = """
            {"schema":"role_assignment@1"}
            """;

        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(RoleAssignmentDelta.class, restored);
        RoleAssignmentDelta delta = (RoleAssignmentDelta) restored;
        assertNull(delta.previousRole());
        assertNull(delta.newRole());
    }

    // ──────────────────────────────────────────────
    // RolePermissionDelta
    // ──────────────────────────────────────────────

    @Test
    void roundTrip_RolePermissionDelta() throws Exception {
        RolePermissionDelta original = RolePermissionDelta.of(
            List.of("GRADE_CREATE"), List.of("GRADE_DELETE"), 10
        );

        String json = objectMapper.writeValueAsString(original);
        AuditDetails restored = objectMapper.readValue(json, AuditDetails.class);

        assertInstanceOf(RolePermissionDelta.class, restored);
        assertEquals(original, restored);
    }
}
