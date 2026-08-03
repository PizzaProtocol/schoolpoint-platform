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
 * End-to-end RBAC chain test for CONTENT_MANAGER after V125.
 *
 * <p>Bounded context split (ADR-009): Platform Administration owns the
 * academic structure, Content Studio owns only educational content.
 * CONTENT_MANAGER must therefore:
 * <ul>
 *   <li>Keep READ access to programs/curriculums (Academic Context panel)</li>
 *   <li>Keep full content permissions (TOPIC_*, LESSON_*, ACTIVITY_*, ...)</li>
 *   <li>LOSE all academic-structure WRITE permissions
 *       (CURRICULUM_* CRUD, PROGRAM_* CRUD)</li>
 * </ul>
 */
class ContentManagerRbacChainIT extends AbstractPostgresIntegrationTest {

    private static final Set<String> REQUIRED_PERMISSIONS = Set.of(
        // Academic context (read-only)
        "PROGRAM_VIEW",
        "CURRICULUM_VIEW",
        "CURRICULUM_GRADE_SUBJECT_VIEW",
        "EDUCATION_SYSTEM_VIEW",
        "SUBJECT_VIEW",
        "GRADE_LEVEL_VIEW",
        // Educational content (full ownership)
        "TOPIC_VIEW", "TOPIC_CREATE", "TOPIC_EDIT", "TOPIC_PUBLISH",
        "LESSON_VIEW", "LESSON_CREATE", "LESSON_EDIT", "LESSON_PUBLISH",
        "ACTIVITY_VIEW", "ACTIVITY_CREATE", "ACTIVITY_EDIT", "ACTIVITY_PUBLISH",
        "QUESTION_VIEW", "QUESTION_CREATE", "QUESTION_EDIT",
        "QUIZ_VIEW", "QUIZ_CREATE", "QUIZ_EDIT", "QUIZ_PUBLISH"
    );

    private static final Set<String> FORBIDDEN_PERMISSIONS = Set.of(
        // Academic structure is Platform Administration territory
        "CURRICULUM_CREATE", "CURRICULUM_EDIT",
        "CURRICULUM_PUBLISH", "CURRICULUM_ARCHIVE", "CURRICULUM_RESTORE",
        "PROGRAM_CREATE", "PROGRAM_EDIT", "PROGRAM_DELETE",
        "PROGRAM_ACTIVATE", "PROGRAM_DEACTIVATE", "PROGRAM_RESTORE",
        "CURRICULUM_GRADE_SUBJECT_CREATE", "CURRICULUM_GRADE_SUBJECT_EDIT",
        "CURRICULUM_GRADE_SUBJECT_DELETE"
    );

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private RolePermissionRepository rolePermissionRepository;

    @Autowired
    private PermissionService permissionService;

    @Test
    void contentManagerHasRequiredButNotForbiddenRolePermissions() {
        Set<String> assignedCodes = rolePermissionRepository.findPermissionCodesByRoleCode(RoleCode.CONTENT_MANAGER);

        for (String perm : REQUIRED_PERMISSIONS) {
            assertTrue(assignedCodes.contains(perm),
                "CONTENT_MANAGER must have permission: " + perm);
        }

        for (String perm : FORBIDDEN_PERMISSIONS) {
            assertTrue(!assignedCodes.contains(perm),
                "CONTENT_MANAGER must NOT have permission (V125): " + perm);
        }
    }

    @Test
    void contentManagerIdentityMeReturnsExpectedPermissions() throws Exception {
        UserEntity cm = testUserFactory.createUserWithEmailAndUsername(
            "content-mgr-rbac-it@test.local", "content-mgr-rbac-it", "Test123!",
            "Content Mgr RBAC IT", RoleCode.CONTENT_MANAGER);

        String token = identityTestHelper.loginAndGetToken(cm.getUsername(), "Test123!");

        MvcResult result = mockMvc.perform(get("/api/v1/identity/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.primaryRole").value(RoleCode.CONTENT_MANAGER.name()))
            .andExpect(jsonPath("$.permissions").isArray())
            .andReturn();

        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        Set<String> permissions = toSet(body.get("permissions"));

        // Must contain workspace permission (derived)
        assertTrue(permissions.contains("CONTENT_WORKSPACE_ACCESS"),
            "CONTENT_MANAGER must have CONTENT_WORKSPACE (derived)");

        // Must contain all required business permissions
        for (String perm : REQUIRED_PERMISSIONS) {
            assertTrue(permissions.contains(perm),
                "identity/me must contain " + perm + " for CONTENT_MANAGER");
        }

        // Must NOT contain academic-structure write permissions
        for (String perm : FORBIDDEN_PERMISSIONS) {
            assertTrue(!permissions.contains(perm),
                "identity/me must NOT contain " + perm + " for CONTENT_MANAGER");
        }

        // Must have defaultWorkspace: content
        JsonNode workspace = body.get("defaultWorkspace");
        assertEquals("content", workspace.asText(),
            "CONTENT_MANAGER defaultWorkspace must be 'content'");
    }

    @Test
    void contentManagerPermissionServiceReturnsExpectedPermissions() {
        UserEntity cm = testUserFactory.createUserWithEmailAndUsername(
            "content-mgr-rbac-svc@test.local", "content-mgr-rbac-svc", "Test123!",
            "Content Mgr RBAC Svc", RoleCode.CONTENT_MANAGER);

        Set<String> effective = permissionService.resolveEffectivePermissions(cm);

        assertTrue(effective.contains("CONTENT_WORKSPACE_ACCESS"),
            "PermissionService must resolve CONTENT_WORKSPACE for CONTENT_MANAGER");

        for (String perm : REQUIRED_PERMISSIONS) {
            assertTrue(effective.contains(perm),
                "PermissionService must resolve " + perm + " for CONTENT_MANAGER");
        }

        for (String perm : FORBIDDEN_PERMISSIONS) {
            assertTrue(!effective.contains(perm),
                "PermissionService must NOT resolve " + perm + " for CONTENT_MANAGER");
        }
    }

    private static Set<String> toSet(JsonNode array) {
        Set<String> set = new HashSet<>();
        if (array != null && array.isArray()) {
            array.forEach(n -> set.add(n.asText()));
        }
        return set;
    }
}
