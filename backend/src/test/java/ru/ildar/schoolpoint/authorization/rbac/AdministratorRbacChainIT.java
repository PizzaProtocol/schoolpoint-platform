package ru.ildar.schoolpoint.authorization.rbac;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MvcResult;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionService;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * End-to-end RBAC chain test for ADMINISTRATOR after V44.
 *
 * <p>Verifies that ADMINISTRATOR:
 * <ul>
 *   <li>Has comprehensive role_permissions in the database</li>
 *   <li>Resolves expected permissions via {@code GET /api/v1/identity/me}</li>
 *   <li>Resolves the correct workspace ("admin")</li>
 *   <li>Contains all critical business permissions</li>
 * </ul>
 */
class AdministratorRbacChainIT extends AbstractPostgresIntegrationTest {

    private static final Set<String> CRITICAL_PERMISSIONS = Set.of(
        "DASHBOARD_VIEW",
        "USER_VIEW", "USER_CREATE", "USER_EDIT",
        "ROLE_VIEW", "ROLE_ASSIGN",
        "AUDIT_VIEW",
        "SETTINGS_VIEW", "SETTINGS_EDIT",
        "SUBJECT_VIEW", "SUBJECT_MANAGE",
        "SCHOOL_VIEW",
        "GRADE_LEVEL_VIEW", "GRADE_LEVEL_MANAGE",
        "CURRICULUM_VIEW", "PROGRAM_VIEW",
        "PROGRAM_CREATE", "PROGRAM_EDIT", "PROGRAM_DELETE",
        "PROGRAM_ACTIVATE", "PROGRAM_DEACTIVATE", "PROGRAM_RESTORE",
        "CURRICULUM_CREATE", "CURRICULUM_EDIT",
        "CURRICULUM_PUBLISH", "CURRICULUM_ARCHIVE", "CURRICULUM_RESTORE",
        "CURRICULUM_GRADE_SUBJECT_CREATE", "CURRICULUM_GRADE_SUBJECT_EDIT",
        "ACCESS_RECOVERY_VIEW", "ACCESS_RECOVERY_RESET_PASSWORD"
    );

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private RolePermissionRepository rolePermissionRepository;

    @Autowired
    private PermissionService permissionService;

    @Test
    void administratorHasComprehensiveRolePermissions() {
        Set<String> assignedCodes = rolePermissionRepository.findPermissionCodesByRoleCode(RoleCode.ADMINISTRATOR);

        assertTrue(assignedCodes.size() > 0,
            "ADMINISTRATOR must have role_permissions after V44");

        for (String perm : CRITICAL_PERMISSIONS) {
            assertTrue(assignedCodes.contains(perm),
                "ADMINISTRATOR must have permission: " + perm);
        }
    }

    @Test
    void administratorIdentityMeReturnsExpectedPermissions() throws Exception {
        UserEntity admin = testUserFactory.createUserWithEmailAndUsername(
            "admin-rbac-it@test.local", "admin-rbac-it", "Test123!",
            "Admin RBAC IT", RoleCode.ADMINISTRATOR);

        String token = identityTestHelper.loginAndGetToken(admin.getUsername(), "Test123!");

        MvcResult result = mockMvc.perform(get("/api/v1/identity/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.primaryRole").value(RoleCode.ADMINISTRATOR.name()))
            .andExpect(jsonPath("$.permissions").isArray())
            .andReturn();

        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        Set<String> permissions = toSet(body.get("permissions"));

        // Must contain workspace permission (derived)
        assertTrue(permissions.contains("ADMIN_WORKSPACE_ACCESS"),
            "ADMINISTRATOR must have ADMIN_WORKSPACE (derived)");

        // Must contain all critical business permissions
        for (String perm : CRITICAL_PERMISSIONS) {
            assertTrue(permissions.contains(perm),
                "identity/me must contain " + perm + " for ADMINISTRATOR");
        }

        // Must NOT contain SYSTEM_WORKSPACE
        assertTrue(!permissions.contains("SYSTEM_WORKSPACE_ACCESS"),
            "ADMINISTRATOR must NOT have SYSTEM_WORKSPACE");

        // Must have defaultWorkspace: admin
        JsonNode workspace = body.get("defaultWorkspace");
        assertEquals("admin", workspace.asText(),
            "ADMINISTRATOR defaultWorkspace must be 'admin'");
    }

    @Test
    void administratorPermissionServiceReturnsExpectedPermissions() {
        UserEntity admin = testUserFactory.createUserWithEmailAndUsername(
            "admin-rbac-svc@test.local", "admin-rbac-svc", "Test123!",
            "Admin RBAC Svc", RoleCode.ADMINISTRATOR);

        Set<String> effective = permissionService.resolveEffectivePermissions(admin);

        // Must contain workspace permission
        assertTrue(effective.contains("ADMIN_WORKSPACE_ACCESS"),
            "PermissionService must resolve ADMIN_WORKSPACE for ADMINISTRATOR");

        // Must contain all critical business permissions
        for (String perm : CRITICAL_PERMISSIONS) {
            assertTrue(effective.contains(perm),
                "PermissionService must resolve " + perm + " for ADMINISTRATOR");
        }

        // Must NOT contain SYSTEM_WORKSPACE
        assertTrue(!effective.contains("SYSTEM_WORKSPACE_ACCESS"),
            "PermissionService must NOT resolve SYSTEM_WORKSPACE for ADMINISTRATOR");
    }

    private static Set<String> toSet(JsonNode array) {
        Set<String> set = new HashSet<>();
        if (array != null && array.isArray()) {
            array.forEach(n -> set.add(n.asText()));
        }
        return set;
    }
}
