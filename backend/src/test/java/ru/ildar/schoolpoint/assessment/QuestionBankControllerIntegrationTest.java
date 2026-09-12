package ru.ildar.schoolpoint.assessment;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import ru.ildar.schoolpoint.assessment.application.dto.*;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class QuestionBankControllerIntegrationTest extends BaseIntegrationTest {

    private static final String ADMIN_EMAIL = "admin@test.com";
    private static final String ADMIN_PASSWORD = "admin123";

    private String adminToken;
    private String exerciseId;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createAdministrator(ADMIN_EMAIL, ADMIN_PASSWORD);
        adminToken = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);
        exerciseId = createTestExercise();
    }

    private String bearer() {
        return identityTestHelper.bearer(adminToken);
    }

    // ====================== Create ======================

    @Test
    void createQuestion_Success() throws Exception {
        String json = """
                {
                    "title": "Test question",
                    "questionText": "What is 2+2?",
                    "explanation": "Simple math",
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 3,
                    "points": 10,
                    "exerciseId": %s,
                    "subjectId": 1,
                    "topicId": 1,
                    "chapterId": 1,
                    "tagIds": [],
                    "options": [
                        {"text": "4", "correct": true, "orderNumber": 1},
                        {"text": "5", "correct": false, "orderNumber": 2}
                    ]
                }
                """.formatted(exerciseId);

        ResultActions result = mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNotEmpty())
                .andExpect(jsonPath("$.currentVersion.title").value("Test question"))
                .andExpect(jsonPath("$.currentVersion.questionType").value("SINGLE_CHOICE"))
                .andExpect(jsonPath("$.currentVersion.difficultyLevel").value(3))
                .andExpect(jsonPath("$.currentVersion.points").value(10))
                .andExpect(jsonPath("$.currentVersion.status").value("DRAFT"))
                .andExpect(jsonPath("$.currentVersion.options.length()").value(2));

        String response = result.andReturn().getResponse().getContentAsString();
        JsonNode node = objectMapper.readTree(response);
        assertNotNull(node.get("id").asText());
    }

    @Test
    void createQuestion_WithoutPoints_DefaultsTo10() throws Exception {
        String json = """
                {
                    "title": "Test",
                    "questionText": "Text?",
                    "exerciseId": %s,
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 2,
                    "options": [
                        {"text": "A", "correct": true, "orderNumber": 1},
                        {"text": "B", "correct": false, "orderNumber": 2}
                    ]
                }
                """.formatted(exerciseId);

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.currentVersion.points").value(10));
    }

    @Test
    void createQuestion_WithSubjectTopicChapter() throws Exception {
        String json = """
                {
                    "title": "Test",
                    "questionText": "Text?",
                    "exerciseId": %s,
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 3,
                    "points": 5,
                    "subjectId": 42,
                    "topicId": 43,
                    "chapterId": 44,
                    "options": [
                        {"text": "A", "correct": true, "orderNumber": 1},
                        {"text": "B", "correct": false, "orderNumber": 2}
                    ]
                }
                """.formatted(exerciseId);

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.currentVersion.subjectId").value(42))
                .andExpect(jsonPath("$.currentVersion.topicId").value(43))
                .andExpect(jsonPath("$.currentVersion.chapterId").value(44));
    }

    @Test
    void createQuestion_SingleChoice_NoCorrectAnswer_ShouldFail() throws Exception {
        String json = """
                {
                    "title": "Test",
                    "questionText": "Text?",
                    "exerciseId": %s,
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 1,
                    "points": 5,
                    "options": [
                        {"text": "A", "correct": false, "orderNumber": 1},
                        {"text": "B", "correct": false, "orderNumber": 2}
                    ]
                }
                """.formatted(exerciseId);

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createQuestion_SingleChoice_MultipleCorrectAnswers_ShouldFail() throws Exception {
        String json = """
                {
                    "title": "Test",
                    "questionText": "Text?",
                    "exerciseId": %s,
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 1,
                    "points": 5,
                    "options": [
                        {"text": "A", "correct": true, "orderNumber": 1},
                        {"text": "B", "correct": true, "orderNumber": 2}
                    ]
                }
                """.formatted(exerciseId);

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createQuestion_TrueFalse_TwoCorrectAnswers_ShouldFail() throws Exception {
        String json = """
                {
                    "title": "Test",
                    "questionText": "Text?",
                    "exerciseId": %s,
                    "questionType": "TRUE_FALSE",
                    "difficultyLevel": 1,
                    "points": 5,
                    "options": [
                        {"text": "True", "correct": true, "orderNumber": 1},
                        {"text": "False", "correct": true, "orderNumber": 2}
                    ]
                }
                """.formatted(exerciseId);

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createQuestion_ShortText_WithOptions_ShouldFail() throws Exception {
        String json = """
                {
                    "title": "Test",
                    "questionText": "Text?",
                    "exerciseId": %s,
                    "questionType": "SHORT_TEXT",
                    "difficultyLevel": 1,
                    "points": 5,
                    "options": [
                        {"text": "A", "correct": true, "orderNumber": 1}
                    ]
                }
                """.formatted(exerciseId);

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createQuestion_Number_WithOptions_ShouldFail() throws Exception {
        String json = """
                {
                    "title": "Test",
                    "questionText": "Text?",
                    "exerciseId": %s,
                    "questionType": "NUMBER",
                    "difficultyLevel": 1,
                    "points": 5,
                    "options": [
                        {"text": "42", "correct": true, "orderNumber": 1}
                    ]
                }
                """.formatted(exerciseId);

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest());
    }

    // ====================== Get ======================

    @Test
    void getQuestion_Success() throws Exception {
        String questionId = createTestQuestion();

        mockMvc.perform(get("/api/v1/questions/{id}", questionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(questionId))
                .andExpect(jsonPath("$.currentVersion").exists())
                .andExpect(jsonPath("$.currentVersion.title").value("Test question"));
    }

    @Test
    void getQuestion_NotFound() throws Exception {
        mockMvc.perform(get("/api/v1/questions/{id}", UUID.randomUUID())
                        .header("Authorization", bearer()))
                .andExpect(status().isNotFound());
    }

    // ====================== Update ======================

    @Test
    void updateDraftQuestion_Success() throws Exception {
        String questionId = createTestQuestion();
        QuestionResponse response = getQuestion(questionId);
        UUID versionId = response.currentVersion().id();
        long expectedVersion = response.currentVersion().version();

        String json = """
                {
                    "title": "Updated title",
                    "questionText": "Updated text?",
                    "exerciseId": %s,
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 5,
                    "points": 20,
                    "subjectId": 99,
                    "tagIds": [],
                    "options": [
                        {"text": "New A", "correct": true, "orderNumber": 1},
                        {"text": "New B", "correct": false, "orderNumber": 2},
                        {"text": "New C", "correct": false, "orderNumber": 3}
                    ],
                    "expectedVersion": %d
                }
                """.formatted(exerciseId, expectedVersion);

        mockMvc.perform(put("/api/v1/questions/{questionId}/versions/{versionId}", questionId, versionId)
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.title").value("Updated title"))
                .andExpect(jsonPath("$.currentVersion.questionText").value("Updated text?"))
                .andExpect(jsonPath("$.currentVersion.difficultyLevel").value(5))
                .andExpect(jsonPath("$.currentVersion.points").value(20))
                .andExpect(jsonPath("$.currentVersion.subjectId").value(99))
                .andExpect(jsonPath("$.currentVersion.options.length()").value(3));
    }

    @Test
    void updateQuestion_VersionLock_Conflict() throws Exception {
        String questionId = createTestQuestion();
        QuestionResponse response = getQuestion(questionId);
        UUID versionId = response.currentVersion().id();

        String json = """
                {
                    "title": "Updated",
                    "questionText": "Text?",
                    "exerciseId": %s,
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 3,
                    "points": 10,
                    "tagIds": [],
                    "options": [
                        {"text": "A", "correct": true, "orderNumber": 1},
                        {"text": "B", "correct": false, "orderNumber": 2}
                    ],
                    "expectedVersion": 999
                }
                """.formatted(exerciseId);

        mockMvc.perform(put("/api/v1/questions/{questionId}/versions/{versionId}", questionId, versionId)
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isConflict());
    }

    // ====================== Create Version ======================

    @Test
    void createNewVersion_FromPublished_Success() throws Exception {
        String questionId = createTestQuestion();
        QuestionResponse response = getQuestion(questionId);
        UUID versionId = response.currentVersion().id();

        // Publish first
        mockMvc.perform(post("/api/v1/questions/{questionId}/versions/{versionId}/publish", questionId, versionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.status").value("PUBLISHED"));

        // Create new version
        mockMvc.perform(post("/api/v1/questions/{id}/versions", questionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.currentVersion.versionNumber").value(2))
                .andExpect(jsonPath("$.currentVersion.status").value("DRAFT"))
                .andExpect(jsonPath("$.currentVersion.title").value("Test question"))
                .andExpect(jsonPath("$.currentVersion.options.length()").value(2));
    }

    @Test
    void createNewVersion_WhenDraftExists_ShouldFail() throws Exception {
        String questionId = createTestQuestion();

        mockMvc.perform(post("/api/v1/questions/{id}/versions", questionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isConflict());
    }

    // ====================== Publish ======================

    @Test
    void publishVersion_Success() throws Exception {
        String questionId = createTestQuestion();
        QuestionResponse response = getQuestion(questionId);
        UUID versionId = response.currentVersion().id();

        mockMvc.perform(post("/api/v1/questions/{questionId}/versions/{versionId}/publish", questionId, versionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.status").value("PUBLISHED"));
    }

    @Test
    void publishVersion_AlreadyPublished_ShouldFail() throws Exception {
        String questionId = createTestQuestion();
        QuestionResponse response = getQuestion(questionId);
        UUID versionId = response.currentVersion().id();

        mockMvc.perform(post("/api/v1/questions/{questionId}/versions/{versionId}/publish", questionId, versionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/questions/{questionId}/versions/{versionId}/publish", questionId, versionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isConflict());
    }

    // ====================== Version History ======================

    @Test
    void getVersionHistory_Success() throws Exception {
        String questionId = createTestQuestion();
        QuestionResponse response = getQuestion(questionId);
        UUID versionId = response.currentVersion().id();

        mockMvc.perform(post("/api/v1/questions/{questionId}/versions/{versionId}/publish", questionId, versionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/questions/{id}/versions", questionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/v1/questions/{id}/versions", questionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));
    }

    // ====================== Delete ======================

    @Test
    void deleteQuestion_ShouldNotAppearInListByExercise() throws Exception {
        String questionId = createTestQuestion();

        // Verify question exists in list
        mockMvc.perform(get("/api/v1/questions")
                        .header("Authorization", bearer())
                        .param("exerciseId", exerciseId)
                        .param("size", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1));

        // Delete the question
        mockMvc.perform(delete("/api/v1/questions/{id}", questionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isNoContent());

        // Verify question no longer appears in list
        mockMvc.perform(get("/api/v1/questions")
                        .header("Authorization", bearer())
                        .param("exerciseId", exerciseId)
                        .param("size", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(0));
    }

    @Test
    void deleteQuestion_ShouldReturn204() throws Exception {
        String questionId = createTestQuestion();

        mockMvc.perform(delete("/api/v1/questions/{id}", questionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isNoContent());
    }

    @Test
    void deleteQuestion_NotFound() throws Exception {
        mockMvc.perform(delete("/api/v1/questions/{id}", UUID.randomUUID())
                        .header("Authorization", bearer()))
                .andExpect(status().isNotFound());
    }

    // ====================== Full Lifecycle ======================

    @Test
    void fullLifecycle_Success() throws Exception {
        // 1. Create DRAFT
        String questionId = createTestQuestion();

        // 2. Edit DRAFT
        QuestionResponse v1 = getQuestion(questionId);
        String editJson = """
                {
                    "title": "Edited",
                    "questionText": "Edited text?",
                    "exerciseId": %s,
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 4,
                    "points": 15,
                    "subjectId": 5,
                    "tagIds": [],
                    "options": [
                        {"text": "X", "correct": true, "orderNumber": 1},
                        {"text": "Y", "correct": false, "orderNumber": 2}
                    ],
                    "expectedVersion": %d
                }
                """.formatted(exerciseId, v1.currentVersion().version());

        mockMvc.perform(put("/api/v1/questions/{questionId}/versions/{versionId}", questionId, v1.currentVersion().id())
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(editJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.title").value("Edited"));

        // 3. Publish
        QuestionResponse v1edited = getQuestion(questionId);
        mockMvc.perform(post("/api/v1/questions/{questionId}/versions/{versionId}/publish", questionId, v1edited.currentVersion().id())
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.status").value("PUBLISHED"));

        // 4. Create new version
        mockMvc.perform(post("/api/v1/questions/{id}/versions", questionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.currentVersion.versionNumber").value(2))
                .andExpect(jsonPath("$.currentVersion.status").value("DRAFT"));

        // 5. Edit new version
        QuestionResponse v2 = getQuestion(questionId);
        String editV2Json = """
                {
                    "title": "Version 2 edited",
                    "questionText": "V2 text?",
                    "exerciseId": %s,
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 5,
                    "points": 25,
                    "subjectId": 10,
                    "tagIds": [],
                    "options": [
                        {"text": "P", "correct": true, "orderNumber": 1},
                        {"text": "Q", "correct": false, "orderNumber": 2},
                        {"text": "R", "correct": false, "orderNumber": 3}
                    ],
                    "expectedVersion": %d
                }
                """.formatted(exerciseId, v2.currentVersion().version());

        mockMvc.perform(put("/api/v1/questions/{questionId}/versions/{versionId}", questionId, v2.currentVersion().id())
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(editV2Json))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.title").value("Version 2 edited"))
                .andExpect(jsonPath("$.currentVersion.options.length()").value(3));

        // 6. Publish v2
        QuestionResponse v2edited = getQuestion(questionId);
        mockMvc.perform(post("/api/v1/questions/{questionId}/versions/{versionId}/publish", questionId, v2edited.currentVersion().id())
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.status").value("PUBLISHED"));

        // 7. Verify version history has 2 versions
        mockMvc.perform(get("/api/v1/questions/{id}/versions", questionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));
    }

    // ====================== Helpers ======================

    private String createTestQuestion() throws Exception {
        String exerciseId = createTestExercise();

        String json = """
                {
                    "title": "Test question",
                    "questionText": "What is 2+2?",
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 3,
                    "points": 10,
                    "exerciseId": %s,
                    "options": [
                        {"text": "4", "correct": true, "orderNumber": 1},
                        {"text": "5", "correct": false, "orderNumber": 2}
                    ]
                }
                """.formatted(exerciseId);

        String response = mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();

        return objectMapper.readTree(response).get("id").asText();
    }

    private QuestionResponse getQuestion(String id) throws Exception {
        String response = mockMvc.perform(get("/api/v1/questions/{id}", id)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();
        return objectMapper.readValue(response, QuestionResponse.class);
    }

    private String createTestExercise() throws Exception {
        String exerciseJson = """
                {
                    "title": "Test Exercise",
                    "description": "Test exercise for integration tests",
                    "exerciseType": "QUIZ",
                    "difficulty": "MEDIUM",
                    "basePoints": 10
                }
                """;

        String response = mockMvc.perform(post("/api/v1/exercises")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(exerciseJson))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();

        return objectMapper.readTree(response).get("id").asText();
    }
}
