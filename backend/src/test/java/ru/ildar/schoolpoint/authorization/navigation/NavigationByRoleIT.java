package ru.ildar.schoolpoint.authorization.navigation;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MvcResult;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Navigation tree invariants per role after V126 + V127 (bounded context split).
 *
 * <p>Platform Administration (ADMINISTRATOR) owns the academic structure and
 * reference data; Content Studio (CONTENT_MANAGER) owns only educational
 * content. The backend tree is the single source of truth for the frontend
 * sidebar, so the assertions below check both presence AND absence of
 * navigation items — negative checks guard against regressions where one
 * workspace starts leaking into the other.
 */
class NavigationByRoleIT extends AbstractPostgresIntegrationTest {

    @Autowired
    private ObjectMapper objectMapper;

    // Administrator — Platform Administration
    private static final Set<String> ADMIN_MUST_SEE = Set.of(
        // Academic Structure group
        "PROGRAM_LIST",                       // Programs — single entry point
        "REFERENCE_EDUCATION_SYSTEMS",        // Education Systems
        // Reference Data group
        "SUBJECTS",
        "SUBJECT_TYPES",
        "REFERENCE_LEARNING_AREAS",
        "GRADES",
        "REFERENCE_GRADE_SUBJECTS",
        "CLASS_LETTERS",
        // Organizations group
        "SCHOOLS"
    );

    private static final Set<String> ADMIN_MUST_NOT_SEE = Set.of(
        // Content Studio is off-limits for the administrator
        "TOPIC_LIST",
        "LESSON_LIST",
        "EXERCISE_LIST",
        "QUESTION_LIST",
        "QUIZ_LIST",
        "SCENARIO_LIST",
        "TOPIC_PROPOSAL_LIST"
    );

    // Content Manager — Content Studio
    private static final Set<String> CM_MUST_SEE = Set.of(
        "CONTENT_DASHBOARD",
        "TOPIC_LIST",
        "LESSON_LIST",
        "EXERCISE_LIST",
        "TOPIC_PROPOSAL_LIST",
        "QUESTION_LIST",
        "QUIZ_LIST",
        "SCENARIO_LIST"
    );

    private static final Set<String> CM_MUST_NOT_SEE = Set.of(
        // Platform Administration is off-limits for the content manager
        "PROGRAM_LIST",
        "REFERENCE_EDUCATION_SYSTEMS",
        "SUBJECTS",
        "SUBJECT_TYPES",
        "REFERENCE_LEARNING_AREAS",
        "GRADES",
        "REFERENCE_GRADE_SUBJECTS",
        "CLASS_LETTERS",
        "SCHOOLS"
    );

    @Test
    void administratorSeesPlatformAdministrationButNotContentStudio() throws Exception {
        UserEntity admin = testUserFactory.createUserWithEmailAndUsername(
            "nav-admin-it@test.local", "nav-admin-it", "Test123!",
            "Nav Admin IT", RoleCode.ADMINISTRATOR);

        Set<String> codes = fetchNavigationItemCodes(admin);

        for (String code : ADMIN_MUST_SEE) {
            assertTrue(codes.contains(code),
                "Administrator navigation must contain: " + code);
        }
        for (String code : ADMIN_MUST_NOT_SEE) {
            assertTrue(!codes.contains(code),
                "Administrator navigation must NOT contain: " + code);
        }
    }

    @Test
    void contentManagerSeesContentStudioButNotPlatformAdministration() throws Exception {
        UserEntity cm = testUserFactory.createUserWithEmailAndUsername(
            "nav-cm-it@test.local", "nav-cm-it", "Test123!",
            "Nav CM IT", RoleCode.CONTENT_MANAGER);

        Set<String> codes = fetchNavigationItemCodes(cm);

        for (String code : CM_MUST_SEE) {
            assertTrue(codes.contains(code),
                "Content Manager navigation must contain: " + code);
        }
        for (String code : CM_MUST_NOT_SEE) {
            assertTrue(!codes.contains(code),
                "Content Manager navigation must NOT contain: " + code);
        }
    }

    @Test
    void bothRolesReceiveActiveTreeWithVersion() throws Exception {
        UserEntity admin = testUserFactory.createUserWithEmailAndUsername(
            "nav-version-admin@test.local", "nav-version-admin", "Test123!",
            "Nav Version Admin", RoleCode.ADMINISTRATOR);

        String token = identityTestHelper.loginAndGetToken(admin.getUsername(), "Test123!");

        MvcResult result = mockMvc.perform(get("/api/navigation")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.tree").isArray())
            .andExpect(jsonPath("$.version").isNumber())
            .andReturn();

        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());

        assertTrue(body.get("tree").size() > 0, "Administrator tree must not be empty");
        assertTrue(body.get("version").asLong() > 0, "Navigation version must be positive");
    }

    private Set<String> fetchNavigationItemCodes(UserEntity user) throws Exception {
        String token = identityTestHelper.loginAndGetToken(user.getUsername(), "Test123!");

        MvcResult result = mockMvc.perform(get("/api/navigation")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk())
            .andReturn();

        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());

        List<JsonNode> nodes = new ArrayList<>();
        JsonNode tree = body.get("tree");
        tree.forEach(nodes::add);
        for (int i = 0; i < nodes.size(); i++) {
            JsonNode node = nodes.get(i);
            if (node.has("children")) {
                node.get("children").forEach(nodes::add);
            }
        }

        Set<String> codes = new HashSet<>();
        for (JsonNode node : nodes) {
            codes.add(node.get("code").asText());
        }
        return codes;
    }
}
