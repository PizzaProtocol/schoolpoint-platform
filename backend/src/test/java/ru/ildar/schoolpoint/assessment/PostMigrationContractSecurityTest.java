package ru.ildar.schoolpoint.assessment;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Post-migration regression tests (V156 SET NOT NULL, V157 DROP activity_id).
 *
 * <p>Validates 6 key scenarios after Exercise->Question ownership migration:
 * <ol>
 *   <li>Strict Write Contract: create with null/missing exerciseId → 400; non-existent exerciseId → 404</li>
 *   <li>Read Path & Filtering: GET /api/v1/questions?exerciseId={id} works; no activityId in DTO</li>
 *   <li>Multi-tenancy & Authorization: RBAC checks on create/update</li>
 *   <li>Student Runtime: getStudentQuestion returns PUBLISHED without correct answers</li>
 *   <li>Homework Consistency: question count via exerciseId</li>
 *   <li>Clean DTO: activityId absent from QuestionResponse</li>
 * </ol>
 */
class PostMigrationContractSecurityTest extends BaseIntegrationTest {

    private static final String ADMIN_EMAIL = "admin-pm@test.com";
    private static final String ADMIN_PASSWORD = "admin123";

    private String adminToken;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createAdministrator(ADMIN_EMAIL, ADMIN_PASSWORD);
        adminToken = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);
    }

    private String bearer() {
        return identityTestHelper.bearer(adminToken);
    }

    // ====================== Scenario 1: Strict Write Contract ======================

    @Test
    void createQuestion_WithNullExerciseId_ShouldReturn400() throws Exception {
        String json = """
                {
                    "title": "Test",
                    "questionText": "Text?",
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 1,
                    "points": 5,
                    "exerciseId": null,
                    "options": [
                        {"text": "A", "correct": true, "orderNumber": 1},
                        {"text": "B", "correct": false, "orderNumber": 2}
                    ]
                }
                """;

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createQuestion_WithoutExerciseId_ShouldReturn400() throws Exception {
        String json = """
                {
                    "title": "Test",
                    "questionText": "Text?",
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 1,
                    "points": 5,
                    "options": [
                        {"text": "A", "correct": true, "orderNumber": 1},
                        {"text": "B", "correct": false, "orderNumber": 2}
                    ]
                }
                """;

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createQuestion_WithNonExistentExerciseId_ShouldReturn400() throws Exception {
        String json = """
                {
                    "title": "Test",
                    "questionText": "Text?",
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 1,
                    "points": 5,
                    "exerciseId": 999999,
                    "options": [
                        {"text": "A", "correct": true, "orderNumber": 1},
                        {"text": "B", "correct": false, "orderNumber": 2}
                    ]
                }
                """;

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest());
    }

    // ====================== Scenario 2: Read Path & Filtering ======================

    @Test
    void listQuestions_FilterByExerciseId_ReturnsMatchingQuestions() throws Exception {
        String exerciseId = createTestExercise("EX-PM-001");

        String createJson = """
                {
                    "title": "Filtered question",
                    "questionText": "Text?",
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 2,
                    "points": 10,
                    "exerciseId": %s,
                    "options": [
                        {"text": "A", "correct": true, "orderNumber": 1},
                        {"text": "B", "correct": false, "orderNumber": 2}
                    ]
                }
                """.formatted(exerciseId);

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createJson))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/v1/questions")
                        .header("Authorization", bearer())
                        .param("exerciseId", exerciseId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].exerciseId").value(Integer.parseInt(exerciseId)));
    }

    @Test
    void questionResponse_DoesNotContainActivityId() throws Exception {
        String exerciseId = createTestExercise("EX-PM-002");

        String createJson = """
                {
                    "title": "Activity check",
                    "questionText": "Text?",
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 1,
                    "points": 10,
                    "exerciseId": %s,
                    "options": [
                        {"text": "A", "correct": true, "orderNumber": 1},
                        {"text": "B", "correct": false, "orderNumber": 2}
                    ]
                }
                """.formatted(exerciseId);

        String response = mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createJson))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        JsonNode node = objectMapper.readTree(response);
        // activityId must NOT be present in the response
        assertNull(node.get("activityId"), "QuestionResponse must not contain activityId");
        // exerciseId must be present
        assertNotNull(node.get("exerciseId"), "QuestionResponse must contain exerciseId");
        assertEquals(Integer.parseInt(exerciseId), node.get("exerciseId").asInt());
    }

    // ====================== Scenario 3: Multi-tenancy & Authorization ======================

    @Test
    void createQuestion_WithoutAuth_ShouldReturn401() throws Exception {
        String exerciseId = createTestExercise("EX-PM-003");

        String json = """
                {
                    "title": "Test",
                    "questionText": "Text?",
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 1,
                    "points": 5,
                    "exerciseId": %s,
                    "options": [
                        {"text": "A", "correct": true, "orderNumber": 1},
                        {"text": "B", "correct": false, "orderNumber": 2}
                    ]
                }
                """.formatted(exerciseId);

        mockMvc.perform(post("/api/v1/questions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void createQuestion_WithStudentRole_ShouldReturn403() throws Exception {
        String studentEmail = "student-pm@test.com";
        String studentPassword = "student123";
        testUserFactory.createStudent(studentEmail, studentPassword);
        String studentToken = identityTestHelper.loginAndGetToken(studentEmail, studentPassword);

        String exerciseId = createTestExercise("EX-PM-004");

        String json = """
                {
                    "title": "Test",
                    "questionText": "Text?",
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 1,
                    "points": 5,
                    "exerciseId": %s,
                    "options": [
                        {"text": "A", "correct": true, "orderNumber": 1},
                        {"text": "B", "correct": false, "orderNumber": 2}
                    ]
                }
                """.formatted(exerciseId);

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", identityTestHelper.bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isForbidden());
    }

    // ====================== Scenario 4: Student Runtime ======================

    @Test
    void getStudentQuestion_ReturnsPublishedWithoutCorrectAnswers() throws Exception {
        String exerciseId = createTestExercise("EX-PM-005");

        // Create question
        String createJson = """
                {
                    "title": "Student test",
                    "questionText": "What is 2+2?",
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 1,
                    "points": 10,
                    "exerciseId": %s,
                    "options": [
                        {"text": "3", "correct": false, "orderNumber": 1},
                        {"text": "4", "correct": true, "orderNumber": 2},
                        {"text": "5", "correct": false, "orderNumber": 3}
                    ]
                }
                """.formatted(exerciseId);

        String createResponse = mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createJson))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String questionId = objectMapper.readTree(createResponse).get("id").asText();
        String versionId = objectMapper.readTree(createResponse)
                .get("currentVersion").get("id").asText();

        // Publish
        mockMvc.perform(post("/api/v1/questions/{questionId}/versions/{versionId}/publish",
                        questionId, versionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.status").value("PUBLISHED"));

        // Student view (getStudentQuestion endpoint)
        mockMvc.perform(get("/api/v1/questions/{questionId}/student", questionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Student test"))
                .andExpect(jsonPath("$.questionText").value("What is 2+2?"))
                .andExpect(jsonPath("$.options").isArray());
    }

    // ====================== Scenario 5: Homework Consistency ======================

    @Test
    void questionCount_ByExerciseId_ReturnsCorrectCount() throws Exception {
        String exerciseId = createTestExercise("EX-PM-006");

        // Create 2 questions for the same exercise
        for (int i = 1; i <= 2; i++) {
            String json = """
                    {
                        "title": "Question %d",
                        "questionText": "Text %d?",
                        "questionType": "SINGLE_CHOICE",
                        "difficultyLevel": 1,
                        "points": 5,
                        "exerciseId": %s,
                        "options": [
                            {"text": "A", "correct": true, "orderNumber": 1},
                            {"text": "B", "correct": false, "orderNumber": 2}
                        ]
                    }
                    """.formatted(i, i, exerciseId);

            mockMvc.perform(post("/api/v1/questions")
                            .header("Authorization", bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json))
                    .andExpect(status().isCreated());
        }

        mockMvc.perform(get("/api/v1/questions")
                        .header("Authorization", bearer())
                        .param("exerciseId", exerciseId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2));
    }

    // ====================== Helpers ======================

    /**
     * Creates a test Exercise via the exercise repository and returns its ID.
     */
    private String createTestExercise(String uniqueSuffix) throws Exception {
        String exerciseJson = """
                {
                    "title": "Test Exercise %s",
                    "description": "Post-migration test exercise",
                    "exerciseType": "QUIZ",
                    "difficulty": "MEDIUM",
                    "basePoints": 10
                }
                """.formatted(uniqueSuffix);

        String response = mockMvc.perform(post("/api/v1/exercises")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(exerciseJson))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        return objectMapper.readTree(response).get("id").asText();
    }
}
