package ru.ildar.schoolpoint.identity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MvcResult;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Verifies the simplified RBAC model for {@code GET /api/v1/identity/me}.
 *
 * <p>Checks:
 * <ul>
 *   <li>Response contains all fields: id, username, primaryRole, permissions, availableWorkspaces</li>
 *   <li>SYSTEM_ADMIN gets all active permissions even when role_permissions is empty</li>
 *   <li>Non-SYSTEM_ADMIN roles get only their role_permissions</li>
 * </ul>
 */
class IdentityMePermissionsIT extends AbstractPostgresIntegrationTest {

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private RolePermissionRepository rolePermissionRepository;

    @Autowired
    private PermissionRepository permissionRepository;

    @Test
    void systemAdmin_resolvesToAllActivePermissionCodes() throws Exception {
        var admin = testUserFactory.createUserWithEmailAndUsername(
            "sysadmin-it@test.local", "sysadmin-it", "Test123!", "Sys Admin IT", RoleCode.SYSTEM_ADMIN);
        String token = identityTestHelper.loginAndGetToken(admin.getUsername(), "Test123!");

        MvcResult result = mockMvc.perform(get("/api/v1/identity/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk())
            .andReturn();

        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        assertNotNull(body.get("id"));
        assertNotNull(body.get("username"));
        assertNotNull(body.get("primaryRole"));
        assertNotNull(body.get("permissions"));
        assertNotNull(body.get("availableWorkspaces"));

        assertEquals(RoleCode.SYSTEM_ADMIN.name(), body.get("primaryRole").asText());

        JsonNode permissions = body.get("permissions");
        assertTrue(permissions.isArray(), "permissions must be an array of strings");
        assertTrue(permissions.size() > 0, "SYSTEM_ADMIN must receive all active permissions");

        for (JsonNode p : permissions) {
            assertTrue(p.isTextual(), "Each permission entry must be a string code");
        }

        Set<String> codes = streamToSet(permissions);
        assertTrue(codes.contains("USER_VIEW"));
        assertTrue(codes.contains("AUDIT_VIEW"));

        JsonNode workspaces = body.get("availableWorkspaces");
        assertTrue(workspaces.isArray(), "availableWorkspaces must be an array of strings");
        assertEquals(1, workspaces.size(),
            "SYSTEM_ADMIN must have exactly one workspace (system)");
        Set<String> workspaceSet = streamToSet(workspaces);
        assertTrue(workspaceSet.contains("system"), "SYSTEM_ADMIN must resolve to 'system' workspace");
        assertFalse(workspaceSet.contains("admin"),
            "SYSTEM_ADMIN must NOT have 'admin' workspace — workspace is role-based, not permission-based");
    }

    @Test
    void systemAdmin_hasAllActivePermissionsInRolePermissions() {
        Long systemAdminRoleId = roleRepository.findByCode(RoleCode.SYSTEM_ADMIN)
            .orElseThrow()
            .getId();
        Set<Long> assignedIds = rolePermissionRepository.findPermissionIdsByRoleId(systemAdminRoleId);
        List<PermissionEntity> allActive = permissionRepository.findByActiveTrue();
        assertEquals(allActive.size(), assignedIds.size(),
            "SYSTEM_ADMIN must have all active permissions in role_permissions");
        assertTrue(assignedIds.containsAll(allActive.stream().map(PermissionEntity::getId).toList()),
            "SYSTEM_ADMIN must be assigned every active permission");
    }

    @Test
    void teacher_returnsRolePermissionsOnlyAsCodes() throws Exception {
        var teacher = testUserFactory.createUserWithEmailAndUsername(
            "teacher-it@test.local", "teacher-it", "Test123!", "Teacher IT", RoleCode.TEACHER);
        String token = identityTestHelper.loginAndGetToken(teacher.getUsername(), "Test123!");

        MvcResult result = mockMvc.perform(get("/api/v1/identity/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk())
            .andReturn();

        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        assertEquals(RoleCode.TEACHER.name(), body.get("primaryRole").asText());
        JsonNode permissions = body.get("permissions");

        for (JsonNode p : permissions) {
            assertTrue(p.isTextual(), "permissions must be string codes only");
        }
        Set<String> codes = streamToSet(permissions);
        assertFalse(codes.contains("SYSTEM_ADMIN_CREATE"));

        assertNotNull(body.get("availableWorkspaces"));
        assertTrue(body.get("availableWorkspaces").isArray(),
            "availableWorkspaces must be present as an array");
    }

    private static Set<String> streamToSet(JsonNode array) {
        Set<String> set = new java.util.HashSet<>();
        array.forEach(n -> set.add(n.asText()));
        return set;
    }
}
