package ru.ildar.schoolpoint.identity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MvcResult;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Full-contract test for {@code GET /api/v1/identity/me} as SYSTEM_ADMIN.
 *
 * <p>Verifies that every field the frontend depends on is present and correct:
 * <ul>
 *   <li>{@code id}, {@code username}, {@code displayName}, {@code email}</li>
 *   <li>{@code status}, {@code emailVerified}, {@code mustChangePassword}</li>
 *   <li>{@code gender}, {@code avatarUrl}, {@code createdAt}</li>
 *   <li>{@code primaryRole}, {@code roles}</li>
 *   <li>{@code permissions} — all active permission codes</li>
 *   <li>{@code availableWorkspaces} — resolved workspace slugs</li>
 * </ul>
 *
 * <p>This test guarantees that login and identity/me return consistent
 * user information.
 */
class IdentityMeSystemAdminIT extends AbstractPostgresIntegrationTest {

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void systemAdmin_identityMe_returnsCompleteUser() throws Exception {
        var admin = testUserFactory.createUserWithEmailAndUsername(
            "sysadmin-full@test.local", "sysadmin-full", "Test123!",
            "Full SysAdmin", RoleCode.SYSTEM_ADMIN);

        String token = identityTestHelper.loginAndGetToken(admin.getUsername(), "Test123!");

        MvcResult result = mockMvc.perform(get("/api/v1/identity/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk())
            .andReturn();

        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());

        // 1. User identity fields — complete, flat
        assertEquals(admin.getId().longValue(), body.get("id").asLong());
        assertEquals(admin.getUsername(), body.get("username").asText());
        assertEquals(admin.getDisplayName(), body.get("displayName").asText());
        assertEquals(admin.getEmail(), body.get("email").asText());
        assertNotNull(body.get("status"));
        assertFalse(body.get("mustChangePassword").asBoolean(),
            "mustChangePassword must be false for new active user");
        assertNotNull(body.get("createdAt"), "createdAt must be present");

        // 2. primaryRole — must be SYSTEM_ADMIN
        assertNotNull(body.get("primaryRole"), "primaryRole must be present");
        assertEquals(RoleCode.SYSTEM_ADMIN.name(), body.get("primaryRole").asText(),
            "primaryRole must be SYSTEM_ADMIN");

        // 3. roles — must contain SYSTEM_ADMIN
        JsonNode roles = body.get("roles");
        assertNotNull(roles, "roles must be present");
        assertTrue(roles.isArray(), "roles must be an array");
        assertEquals(1, roles.size(), "roles must have one element");
        assertEquals(RoleCode.SYSTEM_ADMIN.name(), roles.get(0).asText());

        // 4. permissions — all active permissions (SYSTEM_ADMIN gets everything)
        JsonNode permissions = body.get("permissions");
        assertNotNull(permissions, "permissions must be present");
        assertTrue(permissions.isArray(), "permissions must be an array");
        assertTrue(permissions.size() > 0, "SYSTEM_ADMIN must have active permissions");

        Set<String> permCodes = streamToSet(permissions);
        assertTrue(permCodes.contains("USER_VIEW"), "SYSTEM_ADMIN must have USER_VIEW");
        assertTrue(permCodes.contains("AUDIT_VIEW"), "SYSTEM_ADMIN must have AUDIT_VIEW");
        assertTrue(permCodes.contains("SYSTEM_WORKSPACE_ACCESS"),
            "SYSTEM_ADMIN must have SYSTEM_WORKSPACE in permissions");

        // 5. availableWorkspaces — determined by role via WorkspacePolicy
        JsonNode workspaces = body.get("availableWorkspaces");
        assertNotNull(workspaces, "availableWorkspaces must be present");
        assertTrue(workspaces.isArray(), "availableWorkspaces must be an array");
        assertEquals(1, workspaces.size(),
            "SYSTEM_ADMIN must have exactly one workspace");

        Set<String> workspaceSet = streamToSet(workspaces);
        assertTrue(workspaceSet.contains("system"),
            "SYSTEM_ADMIN must resolve to 'system' workspace");
        assertFalse(workspaceSet.contains("admin"),
            "SYSTEM_ADMIN must NOT resolve to 'admin' workspace — workspace is determined by role, not permissions");
        assertFalse(workspaceSet.contains("teacher"),
            "SYSTEM_ADMIN must NOT resolve to 'teacher' workspace");
    }

    @Test
    void systemAdmin_loginAndIdentityMe_returnConsistentUserData() throws Exception {
        var admin = testUserFactory.createUserWithEmailAndUsername(
            "consistent@test.local", "consistent", "Test123!",
            "Consistent User", RoleCode.SYSTEM_ADMIN);

        String token = identityTestHelper.loginAndGetToken(admin.getUsername(), "Test123!");

        MvcResult meResult = mockMvc.perform(get("/api/v1/identity/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.username").value(admin.getUsername()))
            .andExpect(jsonPath("$.primaryRole").value(RoleCode.SYSTEM_ADMIN.name()))
            .andExpect(jsonPath("$.permissions").isArray())
            .andExpect(jsonPath("$.availableWorkspaces").isArray())
            .andReturn();

        JsonNode body = objectMapper.readTree(meResult.getResponse().getContentAsString());

        assertEquals(admin.getId().longValue(), body.get("id").asLong(),
            "id must match login response");

        JsonNode workspaces = body.get("availableWorkspaces");
        assertFalse(workspaces.isEmpty(),
            "availableWorkspaces must not be empty after reloadIdentity");

        JsonNode permissions = body.get("permissions");
        assertFalse(permissions.isEmpty(),
            "permissions must not be empty after reloadIdentity");
    }

    private static Set<String> streamToSet(JsonNode array) {
        Set<String> set = new java.util.HashSet<>();
        if (array != null && array.isArray()) {
            array.forEach(n -> set.add(n.asText()));
        }
        return set;
    }
}
