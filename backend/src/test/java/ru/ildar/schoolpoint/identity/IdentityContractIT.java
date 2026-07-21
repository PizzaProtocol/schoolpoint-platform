package ru.ildar.schoolpoint.identity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.identity.application.dto.command.LoginCommand;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Contract test verifying that {@code POST /auth/login} and
 * {@code GET /identity/me} return identical user data.
 *
 * <p>After a successful login, the frontend typically calls
 * {@code GET /identity/me} to reload the user. Both responses
 * must be structurally and semantically identical — no field
 * should be lost, transformed, or re-ordered on reload.
 *
 * <p>Tested for all roles: SYSTEM_ADMIN, ADMINISTRATOR, CONTENT_MANAGER,
 * TEACHER, PARENT, STUDENT.
 */
class IdentityContractIT extends AbstractPostgresIntegrationTest {

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void systemAdmin_loginAndIdentityMe_areIdentical() throws Exception {
        assertLoginAndIdentityMeIdentical(RoleCode.SYSTEM_ADMIN);
    }

    @Test
    void administrator_loginAndIdentityMe_areIdentical() throws Exception {
        assertLoginAndIdentityMeIdentical(RoleCode.ADMINISTRATOR);
    }

    @Test
    void contentManager_loginAndIdentityMe_areIdentical() throws Exception {
        assertLoginAndIdentityMeIdentical(RoleCode.CONTENT_MANAGER);
    }

    @Test
    void teacher_loginAndIdentityMe_areIdentical() throws Exception {
        assertLoginAndIdentityMeIdentical(RoleCode.TEACHER);
    }

    @Test
    void parent_loginAndIdentityMe_areIdentical() throws Exception {
        assertLoginAndIdentityMeIdentical(RoleCode.PARENT);
    }

    @Test
    void student_loginAndIdentityMe_areIdentical() throws Exception {
        assertLoginAndIdentityMeIdentical(RoleCode.STUDENT);
    }

    void assertLoginAndIdentityMeIdentical(RoleCode roleCode) throws Exception {
        String suffix = roleCode.name().toLowerCase() + "-contract";
        var user = testUserFactory.createUserWithEmailAndUsername(
            suffix + "@test.local", suffix, "Test123!", roleCode.name(), roleCode);

        // 1. Login
        LoginCommand loginCmd = new LoginCommand(user.getUsername(), "Test123!");
        MvcResult loginResult = mockMvc.perform(post("/api/v1/identity/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(loginCmd)))
            .andExpect(status().isOk())
            .andReturn();

        JsonNode loginBody = objectMapper.readTree(loginResult.getResponse().getContentAsString());
        String token = loginBody.get("accessToken").asText();
        JsonNode loginUser = loginBody.get("user");
        assertNotNull(loginUser, "Login response must have 'user' field");

        // 2. Identity/me
        MvcResult meResult = mockMvc.perform(get("/api/v1/identity/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk())
            .andReturn();

        JsonNode meBody = objectMapper.readTree(meResult.getResponse().getContentAsString());

        // 3. Compare every common field
        String[] fields = {
            "id", "username", "displayName", "email", "status",
            "emailVerified", "mustChangePassword", "primaryRole"
        };
        for (String field : fields) {
            assertEquals(
                loginUser.get(field),
                meBody.get(field),
                roleCode + ": field '" + field + "' must match between login and identity/me");
        }

        // permissions — same codes
        assertEquals(loginUser.get("permissions"), meBody.get("permissions"),
            roleCode + ": permissions must match");

        // availableWorkspaces — same slugs
        assertEquals(loginUser.get("availableWorkspaces"), meBody.get("availableWorkspaces"),
            roleCode + ": availableWorkspaces must match");

        // roles — same list
        assertEquals(loginUser.get("roles"), meBody.get("roles"),
            roleCode + ": roles must match");

        // primaryRole matches role code
        assertEquals(roleCode.name(), loginUser.get("primaryRole").asText(),
            roleCode + ": login primaryRole must match");
        assertEquals(roleCode.name(), meBody.get("primaryRole").asText(),
            roleCode + ": identity/me primaryRole must match");

        // availableWorkspaces is non-null and valid array
        assertNotNull(loginUser.get("availableWorkspaces"), "login: availableWorkspaces must not be null");
        assertNotNull(meBody.get("availableWorkspaces"), "identity/me: availableWorkspaces must not be null");
        assertFalse(loginUser.get("availableWorkspaces").isEmpty(),
            roleCode + ": login availableWorkspaces must not be empty");
        assertFalse(meBody.get("availableWorkspaces").isEmpty(),
            roleCode + ": identity/me availableWorkspaces must not be empty");

        // availableWorkspaces must contain exactly the workspace matching the role
        String expectedWorkspace = switch (roleCode) {
            case SYSTEM_ADMIN -> "system";
            case ADMINISTRATOR -> "admin";
            case CONTENT_MANAGER -> "content";
            case TEACHER -> "teacher";
            case STUDENT -> "student";
            case PARENT -> "parent";
        };
        assertEquals(1, loginUser.get("availableWorkspaces").size(),
            roleCode + ": login must have exactly one workspace");
        assertEquals(expectedWorkspace,
            loginUser.get("availableWorkspaces").get(0).asText(),
            roleCode + ": login workspace must match role");
        assertEquals(1, meBody.get("availableWorkspaces").size(),
            roleCode + ": identity/me must have exactly one workspace");
        assertEquals(expectedWorkspace,
            meBody.get("availableWorkspaces").get(0).asText(),
            roleCode + ": identity/me workspace must match role");
    }
}
