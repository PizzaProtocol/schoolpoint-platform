package ru.ildar.schoolpoint.assessment;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import ru.ildar.schoolpoint.authorization.permission.service.UserPermissionService;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Regression tests for questionType persistence when changing between types.
 *
 * <p>Verifies that:
 * <ul>
 *   <li>SINGLE_CHOICE → FILL_GAPS persists FILL_GAPS</li>
 *   <li>FILL_GAPS → FILL_IN_BLANKS persists FILL_IN_BLANKS</li>
 *   <li>FILL_IN_BLANKS → FILL_GAPS persists FILL_GAPS</li>
 *   <li>After save, a fresh GET returns the new type</li>
 * </ul>
 */
class QuestionTypePersistenceTest extends AbstractPostgresIntegrationTest {

    private static final String ADMIN_EMAIL = "typechange-admin@test.com";
    private static final String ADMIN_PASSWORD = "admin123";

    private String adminToken;
    private String exerciseId;

    @Autowired
    private UserPermissionService userPermissionService;

    @BeforeEach
    void setUp() throws Exception {
        UserEntity admin = testUserFactory.createUserWithEmailAndUsername(
                ADMIN_EMAIL, "typechange-admin", ADMIN_PASSWORD, "Type Change Admin", RoleCode.CONTENT_MANAGER);
        userPermissionService.assignPermission(admin.getId(), PermissionCode.QUESTION_CREATE, admin.getId());
        userPermissionService.assignPermission(admin.getId(), PermissionCode.QUESTION_EDIT, admin.getId());
        userPermissionService.assignPermission(admin.getId(), PermissionCode.QUESTION_PUBLISH, admin.getId());
        adminToken = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);
        exerciseId = createTestExercise();
    }

    private String bearer() {
        return identityTestHelper.bearer(adminToken);
    }

    private String createTestExercise() throws Exception {
        String json = """
                {
                    "title": "Exercise for Type Change Tests",
                    "description": "Tests questionType persistence on type change",
                    "exerciseType": "QUIZ",
                    "difficulty": "MEDIUM",
                    "basePoints": 10
                }
                """;
        String response = mockMvc.perform(post("/api/v1/exercises")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("id").asText();
    }

    /* ── Payloads ── */

    private static final String SINGLE_CHOICE_TEMPLATE = """
            {
                "title": "SC Question",
                "questionText": "Choose one",
                "questionType": "SINGLE_CHOICE",
                "difficultyLevel": 3,
                "points": 10,
                "exerciseId": %s,
                "tagIds": [],
                "options": [
                    {"text": "A", "correct": true, "orderNumber": 1},
                    {"text": "B", "correct": false, "orderNumber": 2}
                ]
            }
            """;

    private static final String FILL_GAPS_TEMPLATE = """
            {
                "title": "FG Question",
                "questionText": "Fill the gaps",
                "questionType": "FILL_GAPS",
                "difficultyLevel": 3,
                "points": 10,
                "exerciseId": %s,
                "tagIds": [],
                "options": [],
                "content": {
                    "content": [
                        {"type": "TEXT", "value": "Answer: "},
                        {"type": "INPUT", "id": "gap-1"},
                        {"type": "TEXT", "value": "."}
                    ],
                    "inputs": [
                        {
                            "id": "gap-1",
                            "inputType": "TEXT",
                            "correctAnswers": ["hello"],
                            "caseSensitive": false
                        }
                    ]
                }
            }
            """;

    private static final String FILL_IN_BLANKS_TEMPLATE = """
            {
                "title": "FIB Question",
                "questionText": "Fill in blanks",
                "questionType": "FILL_IN_BLANKS",
                "difficultyLevel": 3,
                "points": 10,
                "exerciseId": %s,
                "tagIds": [],
                "options": [],
                "content": {
                    "content": [
                        {"type": "TEXT", "value": "Answer: "},
                        {"type": "INPUT", "id": "blank-1"},
                        {"type": "TEXT", "value": "."}
                    ],
                    "inputs": [
                        {
                            "id": "blank-1",
                            "inputType": "TEXT",
                            "correctAnswers": ["world"],
                            "caseSensitive": false
                        }
                    ]
                }
            }
            """;

    /* ════════════════════════════════════════════════════════════════════════
       SINGLE_CHOICE → FILL_GAPS
       ════════════════════════════════════════════════════════════════════════ */

    @Test
    void changeType_singleChoiceToFILL_GAPS_persistsFILL_GAPS() throws Exception {
        // 1. Create as SINGLE_CHOICE
        String createBody = createQuestion(SINGLE_CHOICE_TEMPLATE.formatted(exerciseId));
        JsonNode createNode = objectMapper.readTree(createBody);
        UUID questionId = UUID.fromString(createNode.get("id").asText());
        UUID versionId = UUID.fromString(createNode.get("currentVersion").get("id").asText());
        long expectedVersion = createNode.get("currentVersion").get("version").asLong();

        assertEquals("SINGLE_CHOICE", createNode.get("currentVersion").get("questionType").asText());

        // 2. Update to FILL_GAPS
        String updateJson = FILL_GAPS_TEMPLATE.formatted(exerciseId)
                .replaceFirst("\"expectedVersion\":\\s*\\d+", "\"expectedVersion\": " + expectedVersion);
        String updateBody = mockMvc.perform(put("/api/v1/questions/{qid}/versions/{vid}", questionId, versionId)
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode updateNode = objectMapper.readTree(updateBody);
        assertEquals("FILL_GAPS", updateNode.get("currentVersion").get("questionType").asText(),
                "PUT response must contain questionType=FILL_GAPS");

        // 3. Fresh GET (not from cache)
        String getBody = mockMvc.perform(get("/api/v1/questions/{id}", questionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode getNode = objectMapper.readTree(getBody);
        assertEquals("FILL_GAPS", getNode.get("currentVersion").get("questionType").asText(),
                "Fresh GET must return questionType=FILL_GAPS");
    }

    /* ════════════════════════════════════════════════════════════════════════
       FILL_GAPS → FILL_IN_BLANKS
       ════════════════════════════════════════════════════════════════════════ */

    @Test
    void changeType_fillGapsToFILL_IN_BLANKS_persistsFILL_IN_BLANKS() throws Exception {
        // 1. Create as FILL_GAPS
        String createBody = createQuestion(FILL_GAPS_TEMPLATE.formatted(exerciseId));
        JsonNode createNode = objectMapper.readTree(createBody);
        UUID questionId = UUID.fromString(createNode.get("id").asText());
        UUID versionId = UUID.fromString(createNode.get("currentVersion").get("id").asText());
        long expectedVersion = createNode.get("currentVersion").get("version").asLong();

        assertEquals("FILL_GAPS", createNode.get("currentVersion").get("questionType").asText());

        // 2. Update to FILL_IN_BLANKS
        String updateJson = FILL_IN_BLANKS_TEMPLATE.formatted(exerciseId)
                .replaceFirst("\"expectedVersion\":\\s*\\d+", "\"expectedVersion\": " + expectedVersion);
        String updateBody = mockMvc.perform(put("/api/v1/questions/{qid}/versions/{vid}", questionId, versionId)
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode updateNode = objectMapper.readTree(updateBody);
        assertEquals("FILL_IN_BLANKS", updateNode.get("currentVersion").get("questionType").asText(),
                "PUT response must contain questionType=FILL_IN_BLANKS");

        // 3. Fresh GET
        String getBody = mockMvc.perform(get("/api/v1/questions/{id}", questionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode getNode = objectMapper.readTree(getBody);
        assertEquals("FILL_IN_BLANKS", getNode.get("currentVersion").get("questionType").asText(),
                "Fresh GET must return questionType=FILL_IN_BLANKS");
    }

    /* ════════════════════════════════════════════════════════════════════════
       FILL_IN_BLANKS → FILL_GAPS
       ════════════════════════════════════════════════════════════════════════ */

    @Test
    void changeType_fillInBlanksToFILL_GAPS_persistsFILL_GAPS() throws Exception {
        // 1. Create as FILL_IN_BLANKS
        String createBody = createQuestion(FILL_IN_BLANKS_TEMPLATE.formatted(exerciseId));
        JsonNode createNode = objectMapper.readTree(createBody);
        UUID questionId = UUID.fromString(createNode.get("id").asText());
        UUID versionId = UUID.fromString(createNode.get("currentVersion").get("id").asText());
        long expectedVersion = createNode.get("currentVersion").get("version").asLong();

        assertEquals("FILL_IN_BLANKS", createNode.get("currentVersion").get("questionType").asText());

        // 2. Update to FILL_GAPS
        String updateJson = FILL_GAPS_TEMPLATE.formatted(exerciseId)
                .replaceFirst("\"expectedVersion\":\\s*\\d+", "\"expectedVersion\": " + expectedVersion);
        String updateBody = mockMvc.perform(put("/api/v1/questions/{qid}/versions/{vid}", questionId, versionId)
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode updateNode = objectMapper.readTree(updateBody);
        assertEquals("FILL_GAPS", updateNode.get("currentVersion").get("questionType").asText(),
                "PUT response must contain questionType=FILL_GAPS");

        // 3. Fresh GET
        String getBody = mockMvc.perform(get("/api/v1/questions/{id}", questionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode getNode = objectMapper.readTree(getBody);
        assertEquals("FILL_GAPS", getNode.get("currentVersion").get("questionType").asText(),
                "Fresh GET must return questionType=FILL_GAPS");

        // 4. Verify content also persisted as FILL_GAPS content
        JsonNode content = getNode.get("currentVersion").get("content");
        assertEquals(3, content.get("content").size(), "FILL_GAPS content must have 3 elements");
        assertEquals(1, content.get("inputs").size(), "FILL_GAPS inputs must have 1 entry");
        assertEquals("gap-1", content.get("inputs").get(0).get("id").asText());
    }

    /* ════════════════════════════════════════════════════════════════════════
       SINGLE_CHOICE → FILL_GAPS → FILL_IN_BLANKS round-trip
       ════════════════════════════════════════════════════════════════════════ */

    @Test
    void changeType_fullRoundTrip_singleToFILL_GapsToFILL_IN_BLANKS() throws Exception {
        // 1. Create as SINGLE_CHOICE
        String createBody = createQuestion(SINGLE_CHOICE_TEMPLATE.formatted(exerciseId));
        JsonNode node = objectMapper.readTree(createBody);
        UUID questionId = UUID.fromString(node.get("id").asText());
        UUID versionId = UUID.fromString(node.get("currentVersion").get("id").asText());
        long ver = node.get("currentVersion").get("version").asLong();
        assertEquals("SINGLE_CHOICE", node.get("currentVersion").get("questionType").asText());

        // 2. Change to FILL_GAPS
        String json2 = FILL_GAPS_TEMPLATE.formatted(exerciseId)
                .replaceFirst("\"expectedVersion\":\\s*\\d+", "\"expectedVersion\": " + ver);
        String body2 = mockMvc.perform(put("/api/v1/questions/{qid}/versions/{vid}", questionId, versionId)
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json2))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        node = objectMapper.readTree(body2);
        assertEquals("FILL_GAPS", node.get("currentVersion").get("questionType").asText());
        versionId = UUID.fromString(node.get("currentVersion").get("id").asText());
        ver = node.get("currentVersion").get("version").asLong();

        // 3. Change to FILL_IN_BLANKS
        String json3 = FILL_IN_BLANKS_TEMPLATE.formatted(exerciseId)
                .replaceFirst("\"expectedVersion\":\\s*\\d+", "\"expectedVersion\": " + ver);
        String body3 = mockMvc.perform(put("/api/v1/questions/{qid}/versions/{vid}", questionId, versionId)
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json3))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        node = objectMapper.readTree(body3);
        assertEquals("FILL_IN_BLANKS", node.get("currentVersion").get("questionType").asText());

        // 4. Fresh GET confirms FILL_IN_BLANKS
        String getBody = mockMvc.perform(get("/api/v1/questions/{id}", questionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode finalNode = objectMapper.readTree(getBody);
        assertEquals("FILL_IN_BLANKS", finalNode.get("currentVersion").get("questionType").asText(),
                "Full round-trip must end with FILL_IN_BLANKS");
    }

    /* ── Helper ── */

    private String createQuestion(String json) throws Exception {
        return mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
    }
}
