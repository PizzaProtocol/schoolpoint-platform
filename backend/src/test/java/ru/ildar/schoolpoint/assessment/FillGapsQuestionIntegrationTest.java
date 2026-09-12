package ru.ildar.schoolpoint.assessment;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import ru.ildar.schoolpoint.authorization.permission.service.UserPermissionService;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration tests for FILL_GAPS question type persistence.
 *
 * Verifies that FILL_GAPS content, per-placeholder settings,
 * and multiple placeholders survive the full create → read → update → reload cycle.
 */
class FillGapsQuestionIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String ADMIN_EMAIL = "fillgaps-admin@test.com";
    private static final String ADMIN_PASSWORD = "admin123";

    private String adminToken;
    private String exerciseId;

    @Autowired
    private UserPermissionService userPermissionService;

    @BeforeEach
    void setUp() throws Exception {
        UserEntity admin = testUserFactory.createUserWithEmailAndUsername(
                ADMIN_EMAIL, "fillgaps-admin", ADMIN_PASSWORD, "Fill Gaps Admin", RoleCode.CONTENT_MANAGER);
        userPermissionService.assignPermission(admin.getId(), PermissionCode.QUESTION_CREATE, admin.getId());
        userPermissionService.assignPermission(admin.getId(), PermissionCode.QUESTION_EDIT, admin.getId());
        userPermissionService.assignPermission(admin.getId(), PermissionCode.QUESTION_PUBLISH, admin.getId());
        adminToken = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);
        exerciseId = createTestExercise();
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }

    private String createTestExercise() throws Exception {
        String exerciseJson = """
                {
                    "title": "Test Exercise for FILL_GAPS",
                    "description": "Fill gaps persistence test",
                    "exerciseType": "QUIZ",
                    "difficulty": "MEDIUM",
                    "basePoints": 10
                }
                """;

        String response = mockMvc.perform(post("/api/v1/exercises")
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(exerciseJson))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();

        return objectMapper.readTree(response).get("id").asText();
    }

    /* ── FILL_GAPS test payload ── */

    private static final String FILL_GAPS_TEMPLATE = """
            {
                "title": "Fill Gaps Question",
                "questionText": "Решите уравнение и заполните пропуски",
                "questionType": "FILL_GAPS",
                "difficultyLevel": 3,
                "points": 10,
                "exerciseId": %s,
                "tagIds": [],
                "options": [],
                "content": {
                    "content": [
                        {"type": "TEXT", "value": "Решите: 2x + 5 = "},
                        {"type": "INPUT", "id": "gap-1"},
                        {"type": "TEXT", "value": ". Затем заполните "},
                        {"type": "INPUT", "id": "gap-2"},
                        {"type": "TEXT", "value": "."}
                    ],
                    "inputs": [
                        {
                            "id": "gap-1",
                            "inputType": "NUMBER",
                            "correctAnswers": ["-2.5"],
                            "caseSensitive": false,
                            "trimWhitespace": true,
                            "normalizeWhitespace": false,
                            "normalizeYo": true
                        },
                        {
                            "id": "gap-2",
                            "inputType": "TEXT",
                            "correctAnswers": ["Москва", "москва"],
                            "caseSensitive": true,
                            "trimWhitespace": false,
                            "normalizeWhitespace": true,
                            "normalizeYo": false
                        }
                    ]
                }
            }
            """;

    /* ════════════════════════════════════════════════════════════════════════
       CREATE → READ round-trip
       ════════════════════════════════════════════════════════════════════════ */

    @Test
    void createFillGaps_allFieldsPersisted() throws Exception {
        ResultActions result = createQuestion(FILL_GAPS_TEMPLATE.formatted(exerciseId));

        result.andExpect(status().isCreated())
                .andExpect(jsonPath("$.currentVersion.questionType").value("FILL_GAPS"))
                .andExpect(jsonPath("$.currentVersion.content.content.length()").value(5))
                .andExpect(jsonPath("$.currentVersion.content.inputs.length()").value(2));

        // Verify gap-1 (NUMBER)
        result.andExpect(jsonPath("$.currentVersion.content.inputs[0].id").value("gap-1"))
                .andExpect(jsonPath("$.currentVersion.content.inputs[0].inputType").value("NUMBER"))
                .andExpect(jsonPath("$.currentVersion.content.inputs[0].correctAnswers[0]").value("-2.5"))
                .andExpect(jsonPath("$.currentVersion.content.inputs[0].caseSensitive").value(false))
                .andExpect(jsonPath("$.currentVersion.content.inputs[0].trimWhitespace").value(true))
                .andExpect(jsonPath("$.currentVersion.content.inputs[0].normalizeWhitespace").value(false))
                .andExpect(jsonPath("$.currentVersion.content.inputs[0].normalizeYo").value(true));

        // Verify gap-2 (TEXT)
        result.andExpect(jsonPath("$.currentVersion.content.inputs[1].id").value("gap-2"))
                .andExpect(jsonPath("$.currentVersion.content.inputs[1].inputType").value("TEXT"))
                .andExpect(jsonPath("$.currentVersion.content.inputs[1].correctAnswers[0]").value("Москва"))
                .andExpect(jsonPath("$.currentVersion.content.inputs[1].correctAnswers[1]").value("москва"))
                .andExpect(jsonPath("$.currentVersion.content.inputs[1].caseSensitive").value(true))
                .andExpect(jsonPath("$.currentVersion.content.inputs[1].trimWhitespace").value(false))
                .andExpect(jsonPath("$.currentVersion.content.inputs[1].normalizeWhitespace").value(true))
                .andExpect(jsonPath("$.currentVersion.content.inputs[1].normalizeYo").value(false));
    }

    @Test
    void createAndReload_preservesAllSettings() throws Exception {
        String body = createQuestion(FILL_GAPS_TEMPLATE.formatted(exerciseId))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        JsonNode node = objectMapper.readTree(body);
        UUID questionId = UUID.fromString(node.get("id").asText());

        // Reload via GET
        String reloadBody = mockMvc.perform(get("/api/v1/questions/{id}", questionId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode reload = objectMapper.readTree(reloadBody);

        // Verify questionType
        assertEquals("FILL_GAPS", reload.get("currentVersion").get("questionType").asText());

        // Verify IDs are stable
        assertEquals("gap-1", reload.get("currentVersion").get("content").get("inputs").get(0).get("id").asText());
        assertEquals("gap-2", reload.get("currentVersion").get("content").get("inputs").get(1).get("id").asText());

        // Verify input types are stable
        assertEquals("NUMBER", reload.get("currentVersion").get("content").get("inputs").get(0).get("inputType").asText());
        assertEquals("TEXT", reload.get("currentVersion").get("content").get("inputs").get(1).get("inputType").asText());

        // Verify correctAnswers are stable
        assertEquals("-2.5", reload.get("currentVersion").get("content").get("inputs").get(0).get("correctAnswers").get(0).asText());
        assertEquals("Москва", reload.get("currentVersion").get("content").get("inputs").get(1).get("correctAnswers").get(0).asText());
        assertEquals("москва", reload.get("currentVersion").get("content").get("inputs").get(1).get("correctAnswers").get(1).asText());

        // Verify per-placeholder settings are stable
        JsonNode gap1 = reload.get("currentVersion").get("content").get("inputs").get(0);
        assertFalse(gap1.get("caseSensitive").asBoolean());
        assertTrue(gap1.get("trimWhitespace").asBoolean());
        assertFalse(gap1.get("normalizeWhitespace").asBoolean());
        assertTrue(gap1.get("normalizeYo").asBoolean());

        JsonNode gap2 = reload.get("currentVersion").get("content").get("inputs").get(1);
        assertTrue(gap2.get("caseSensitive").asBoolean());
        assertFalse(gap2.get("trimWhitespace").asBoolean());
        assertTrue(gap2.get("normalizeWhitespace").asBoolean());
        assertFalse(gap2.get("normalizeYo").asBoolean());
    }

    /* ════════════════════════════════════════════════════════════════════════
       UPDATE → RELOAD
       ════════════════════════════════════════════════════════════════════════ */

    @Test
    void updateFillGaps_settingsSurviveUpdate() throws Exception {
        // Create
        String createBody = createQuestion(FILL_GAPS_TEMPLATE.formatted(exerciseId))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        JsonNode createNode = objectMapper.readTree(createBody);
        UUID questionId = UUID.fromString(createNode.get("id").asText());
        UUID draftId = UUID.fromString(createNode.get("currentVersion").get("id").asText());
        long expectedVersion = createNode.get("currentVersion").get("version").asLong();

        // Update: change gap-2 trimWhitespace from false → true and add a correct answer
        String updateJson = """
                {
                    "title": "Fill Gaps Question v2",
                    "questionText": "Решите уравнение и заполните пропуски (v2)",
                    "questionType": "FILL_GAPS",
                    "difficultyLevel": 3,
                    "points": 10,
                    "tagIds": [],
                    "options": [],
                    "content": {
                        "content": [
                            {"type": "TEXT", "value": "Решите: 3x + 7 = "},
                            {"type": "INPUT", "id": "gap-1"},
                            {"type": "TEXT", "value": ". Ответ: "},
                            {"type": "INPUT", "id": "gap-2"},
                            {"type": "TEXT", "value": "."}
                        ],
                        "inputs": [
                            {
                                "id": "gap-1",
                                "inputType": "NUMBER",
                                "correctAnswers": ["-2.333"],
                                "caseSensitive": false,
                                "trimWhitespace": true,
                                "normalizeWhitespace": true,
                                "normalizeYo": true
                            },
                            {
                                "id": "gap-2",
                                "inputType": "TEXT",
                                "correctAnswers": ["Москва", "москва", "MOSCOW"],
                                "caseSensitive": false,
                                "trimWhitespace": true,
                                "normalizeWhitespace": true,
                                "normalizeYo": true
                            }
                        ]
                    },
                    "expectedVersion": %d
                }
                """.formatted(expectedVersion);

        mockMvc.perform(put("/api/v1/questions/{questionId}/versions/{versionId}", questionId, draftId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson))
                .andExpect(status().isOk());

        // Reload and verify updated values
        String reloadBody = mockMvc.perform(get("/api/v1/questions/{id}", questionId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode reload = objectMapper.readTree(reloadBody);

        // Verify updated content
        assertEquals("Решите: 3x + 7 = ", reload.get("currentVersion").get("content").get("content").get(0).get("value").asText());
        assertEquals("-2.333", reload.get("currentVersion").get("content").get("inputs").get(0).get("correctAnswers").get(0).asText());

        // Verify updated settings (gap-2 caseSensitive changed from true → false)
        JsonNode updatedGap2 = reload.get("currentVersion").get("content").get("inputs").get(1);
        assertFalse(updatedGap2.get("caseSensitive").asBoolean(), "caseSensitive should be false after update");
        assertTrue(updatedGap2.get("trimWhitespace").asBoolean(), "trimWhitespace should be true after update");
        assertEquals(3, updatedGap2.get("correctAnswers").size(), "should have 3 correct answers after update");
    }

    /* ════════════════════════════════════════════════════════════════════════
       PUBLISH
       ════════════════════════════════════════════════════════════════════════ */

    @Test
    void publishFillGaps_validContent_succeeds() throws Exception {
        QuestionIds ids = createAndPublish(FILL_GAPS_TEMPLATE.formatted(exerciseId));

        // Verify published version has correct content
        mockMvc.perform(get("/api/v1/questions/{id}", ids.questionId())
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publishedVersion.questionType").value("FILL_GAPS"))
                .andExpect(jsonPath("$.publishedVersion.content.inputs.length()").value(2))
                .andExpect(jsonPath("$.publishedVersion.content.inputs[0].inputType").value("NUMBER"))
                .andExpect(jsonPath("$.publishedVersion.content.inputs[1].inputType").value("TEXT"));
    }

    @Test
    void publishFillGaps_invalidContent_noInputElements_fails() throws Exception {
        // Create with valid content
        String body = createQuestion(FILL_GAPS_TEMPLATE.formatted(exerciseId))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        JsonNode node = objectMapper.readTree(body);
        UUID questionId = UUID.fromString(node.get("id").asText());
        UUID draftId = UUID.fromString(node.get("currentVersion").get("id").asText());
        long expectedVersion = node.get("currentVersion").get("version").asLong();

        // Update with invalid content: no INPUT elements (only TEXT)
        String invalidUpdate = """
                {
                    "title": "Invalid FILL_GAPS",
                    "questionText": "No inputs here",
                    "questionType": "FILL_GAPS",
                    "difficultyLevel": 3,
                    "points": 10,
                    "tagIds": [],
                    "options": [],
                    "content": {
                        "content": [
                            {"type": "TEXT", "value": "Just text, no inputs"}
                        ],
                        "inputs": []
                    },
                    "expectedVersion": %d
                }
                """.formatted(expectedVersion);

        mockMvc.perform(put("/api/v1/questions/{questionId}/versions/{versionId}", questionId, draftId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidUpdate))
                .andExpect(status().isOk());

        // Attempt to publish — should fail because FILL_GAPS requires at least one INPUT element
        mockMvc.perform(post("/api/v1/questions/{questionId}/versions/{versionId}/publish",
                        questionId, draftId)
                .header("Authorization", bearer(adminToken)))
                .andExpect(status().isBadRequest());
    }

    /* ════════════════════════════════════════════════════════════════════════
       Settings independence
       ════════════════════════════════════════════════════════════════════════ */

    @Test
    void placeholdersWithDifferentSettings_remainIndependent() throws Exception {
        String body = createQuestion(FILL_GAPS_TEMPLATE.formatted(exerciseId))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        JsonNode node = objectMapper.readTree(body);
        UUID questionId = UUID.fromString(node.get("id").asText());

        String reloadBody = mockMvc.perform(get("/api/v1/questions/{id}", questionId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode reload = objectMapper.readTree(reloadBody);
        JsonNode gap1 = reload.get("currentVersion").get("content").get("inputs").get(0);
        JsonNode gap2 = reload.get("currentVersion").get("content").get("inputs").get(1);

        // gap-1: trimWhitespace=true, normalizeYo=true
        assertTrue(gap1.get("trimWhitespace").asBoolean());
        assertTrue(gap1.get("normalizeYo").asBoolean());

        // gap-2: trimWhitespace=false, normalizeYo=false
        assertFalse(gap2.get("trimWhitespace").asBoolean());
        assertFalse(gap2.get("normalizeYo").asBoolean());

        // Verify they are independent (different values, not sharing state)
        assertFalse(gap1.get("caseSensitive").asBoolean());
        assertTrue(gap2.get("caseSensitive").asBoolean());
        assertFalse(gap1.get("normalizeWhitespace").asBoolean());
        assertTrue(gap2.get("normalizeWhitespace").asBoolean());
    }

    // ════════════════════════════════════════════════════════════════════════════
    //  INPUT regression guard
    // ════════════════════════════════════════════════════════════════════════════

    @Test
    void inputQuestion_stillSupportsExpressionType() throws Exception {
        String inputJson = """
                {
                    "title": "INPUT with EXPRESSION",
                    "questionText": "Введите формулу",
                    "questionType": "INPUT",
                    "difficultyLevel": 2,
                    "points": 10,
                    "exerciseId": %s,
                    "tagIds": [],
                    "options": [],
                    "content": {
                        "content": [
                            {"type": "INPUT", "id": "expr_1"}
                        ],
                        "inputs": [
                            {"id": "expr_1", "inputType": "TEXT", "correctAnswers": ["x^2"]}
                        ]
                    }
                }
                """.formatted(exerciseId);

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(inputJson))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.currentVersion.questionType").value("INPUT"))
                .andExpect(jsonPath("$.currentVersion.content.inputs[0].inputType").value("TEXT"))
                .andExpect(jsonPath("$.currentVersion.content.inputs[0].correctAnswers[0]").value("x^2"));
    }

    // ════════════════════════════════════════════════════════════════════════════
    //  Helpers
    // ════════════════════════════════════════════════════════════════════════════

    private ResultActions createQuestion(String json) throws Exception {
        String body;
        if (!json.contains("\"exerciseId\"")) {
            body = json.replaceFirst("\\{", "{\n    \"exerciseId\": " + exerciseId + ",");
        } else {
            body = json;
        }
        return mockMvc.perform(post("/api/v1/questions")
                .header("Authorization", bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private QuestionIds createAndPublish(String json) throws Exception {
        String body = createQuestion(json)
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        JsonNode node = objectMapper.readTree(body);
        UUID questionId = UUID.fromString(node.get("id").asText());
        UUID versionId = UUID.fromString(node.get("currentVersion").get("id").asText());

        mockMvc.perform(post("/api/v1/questions/{questionId}/versions/{versionId}/publish",
                        questionId, versionId)
                .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.status").value("PUBLISHED"));

        return new QuestionIds(questionId, versionId);
    }

    private record QuestionIds(UUID questionId, UUID versionId) {
    }
}
