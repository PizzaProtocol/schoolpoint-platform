package ru.ildar.schoolpoint.assessment;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import ru.ildar.schoolpoint.assessment.domain.QuestionAttemptEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionAttemptRepository;
import ru.ildar.schoolpoint.authorization.permission.service.UserPermissionService;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class InputQuestionIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String CONTENT_EMAIL = "input-content@test.com";
    private static final String CONTENT_PASSWORD = "content123";
    private static final String STUDENT_EMAIL = "input-student@test.com";
    private static final String STUDENT_PASSWORD = "student123";

    private String contentManagerToken;
    private String studentToken;
    private UserEntity student;
    private String exerciseId;

    @Autowired
    private QuestionAttemptRepository questionAttemptRepository;

    @Autowired
    private UserPermissionService userPermissionService;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createUserWithEmailAndUsername(
                CONTENT_EMAIL, "input-content", CONTENT_PASSWORD, "Content Manager", RoleCode.CONTENT_MANAGER);
        student = testUserFactory.createStudent(STUDENT_EMAIL, STUDENT_PASSWORD);
        userPermissionService.assignPermission(student.getId(), PermissionCode.QUESTION_ANSWER, student.getId());
        contentManagerToken = identityTestHelper.loginAndGetToken(CONTENT_EMAIL, CONTENT_PASSWORD);
        studentToken = identityTestHelper.loginAndGetToken(STUDENT_EMAIL, STUDENT_PASSWORD);
        exerciseId = createTestExercise();
    }

    private String createTestExercise() throws Exception {
        String exerciseJson = """
                {
                    "title": "Test Exercise for INPUT",
                    "description": "Input question test",
                    "exerciseType": "QUIZ",
                    "difficulty": "MEDIUM",
                    "basePoints": 10
                }
                """;

        String response = mockMvc.perform(post("/api/v1/exercises")
                        .header("Authorization", bearer(contentManagerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(exerciseJson))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();

        return objectMapper.readTree(response).get("id").asText();
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }

    private String answerBody(UUID questionVersionId, String answersJson) {
        return "{\"questionVersionId\": \"" + questionVersionId + "\", "
                + answersJson.substring(1, answersJson.length() - 1) + "}";
    }

    // NOTE: exerciseId is injected via createQuestion() helper, not in this template.
    private static final String SINGLE_INPUT_QUESTION_TEMPLATE = """
            {
                "title": "Simple addition",
                "questionText": "10 + ___ = 12",
                "explanation": "10 + 2 = 12",
                "questionType": "INPUT",
                "difficultyLevel": 2,
                "points": 10,
                "exerciseId": %s,
                "subjectId": 1,
                "topicId": 1,
                "chapterId": 1,
                "tagIds": [],
                "options": [],
                "content": {
                    "content": [
                        {"type": "TEXT", "value": "10 + "},
                        {"type": "INPUT", "id": "input_1"},
                        {"type": "TEXT", "value": " = 12"}
                    ],
                    "inputs": [
                        {"id": "input_1", "inputType": "NUMBER", "correctAnswers": ["2"]}
                    ]
                }
            }
            """;

    // ====================== Create ======================

    @Test
    void createInputQuestion_adminSeesCorrectAnswers() throws Exception {
        ResultActions result = createQuestion(SINGLE_INPUT_QUESTION_TEMPLATE.formatted(exerciseId));

        result.andExpect(status().isCreated())
                .andExpect(jsonPath("$.currentVersion.questionType").value("INPUT"))
                .andExpect(jsonPath("$.currentVersion.content.content.length()").value(3))
                .andExpect(jsonPath("$.currentVersion.content.content[1].type").value("INPUT"))
                .andExpect(jsonPath("$.currentVersion.content.content[1].id").value("input_1"))
                .andExpect(jsonPath("$.currentVersion.content.inputs[0].id").value("input_1"))
                .andExpect(jsonPath("$.currentVersion.content.inputs[0].inputType").value("NUMBER"))
                .andExpect(jsonPath("$.currentVersion.content.inputs[0].correctAnswers[0]").value("2"))
                .andExpect(jsonPath("$.currentVersion.options.length()").value(0));
    }

    @Test
    void createInputQuestion_withoutContent_fails() throws Exception {
        String json = """
                {
                    "title": "No content",
                    "questionText": "10 + ___ = 12",
                    "questionType": "INPUT",
                    "difficultyLevel": 2,
                    "points": 10,
                    "subjectId": 1,
                    "topicId": 1,
                    "chapterId": 1,
                    "options": []
                }
                """;

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer(contentManagerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createInputQuestion_withOptions_fails() throws Exception {
        String json = """
                {
                    "title": "Bad options",
                    "questionText": "10 + ___ = 12",
                    "questionType": "INPUT",
                    "difficultyLevel": 2,
                    "points": 10,
                    "subjectId": 1,
                    "topicId": 1,
                    "chapterId": 1,
                    "options": [{"text": "2", "correct": true, "orderNumber": 1}],
                    "content": {
                        "content": [{"type": "INPUT", "id": "input_1"}],
                        "inputs": [{"id": "input_1", "inputType": "NUMBER", "correctAnswers": ["2"]}]
                    }
                }
                """;

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer(contentManagerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createInputQuestion_duplicateInputIds_fails() throws Exception {
        String json = """
                {
                    "title": "Duplicate ids",
                    "questionText": "5 + ___ = ___",
                    "questionType": "INPUT",
                    "difficultyLevel": 2,
                    "points": 10,
                    "subjectId": 1,
                    "topicId": 1,
                    "chapterId": 1,
                    "options": [],
                    "content": {
                        "content": [
                            {"type": "INPUT", "id": "input_1"},
                            {"type": "INPUT", "id": "input_1"}
                        ],
                        "inputs": [{"id": "input_1", "inputType": "NUMBER", "correctAnswers": ["2"]}]
                    }
                }
                """;

        mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer(contentManagerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest());
    }

    // ====================== Full cycle ======================

    @Test
    void fullCycle_createPublishStudentGetAnswer_isPersisted() throws Exception {
        QuestionIds ids = createAndPublish(SINGLE_INPUT_QUESTION_TEMPLATE.formatted(exerciseId));

        String studentBody = mockMvc.perform(get("/api/v1/questions/{questionId}/student", ids.questionId())
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questionVersionId").value(ids.versionId().toString()))
                .andExpect(jsonPath("$.questionText").value("10 + ___ = 12"))
                .andExpect(jsonPath("$.points").value(10))
                .andExpect(jsonPath("$.content.length()").value(3))
                .andExpect(jsonPath("$.content[1].type").value("INPUT"))
                .andExpect(jsonPath("$.content[1].id").value("input_1"))
                .andExpect(jsonPath("$.inputs.length()").value(1))
                .andExpect(jsonPath("$.inputs[0].id").value("input_1"))
                .andExpect(jsonPath("$.inputs[0].inputType").value("NUMBER"))
                .andExpect(jsonPath("$.correctAnswers").doesNotExist())
                .andReturn().getResponse().getContentAsString();

        assertFalse(studentBody.contains("correctAnswers"),
                "student response must not contain correctAnswers anywhere");

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(), "{\"answers\": {\"input_1\": \"2\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.earnedPoints").value(10))
                .andExpect(jsonPath("$.maxPoints").value(10))
                .andExpect(jsonPath("$.inputResults.input_1").value(true));

        List<QuestionAttemptEntity> attempts =
                questionAttemptRepository.findByStudentIdAndQuestionVersionId(student.getId(), ids.versionId());
        assertEquals(1, attempts.size());
        QuestionAttemptEntity attempt = attempts.get(0);
        assertTrue(attempt.getCorrect());
        assertEquals(10, attempt.getEarnedPoints());
        assertTrue(attempt.getAnswerJson().contains("\"input_1\":\"2\""));
        assertTrue(attempt.getSnapshotJson().contains("\"correctAnswers\":[\"2\"]"),
                "snapshot must contain the full evaluation contract with correct answers");
        assertTrue(attempt.getSnapshotJson().contains("\"caseSensitive\":false"));
    }

    @Test
    void wrongAnswer_earnsZeroPoints() throws Exception {
        QuestionIds ids = createAndPublish(SINGLE_INPUT_QUESTION_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(), "{\"answers\": {\"input_1\": \"3\"}}")))
                .andDo(org.springframework.test.web.servlet.result.MockMvcResultHandlers.print())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(false))
                .andExpect(jsonPath("$.earnedPoints").value(0))
                .andExpect(jsonPath("$.inputResults.input_1").value(false));
    }

    @Test
    void multipleInputs_scoredIndependently() throws Exception {
        String json = """
                {
                    "title": "Two inputs",
                    "questionText": "5 + ___ = ___",
                    "questionType": "INPUT",
                    "difficultyLevel": 2,
                    "points": 10,
                    "subjectId": 1,
                    "topicId": 1,
                    "chapterId": 1,
                    "options": [],
                    "content": {
                        "content": [
                            {"type": "TEXT", "value": "5 + "},
                            {"type": "INPUT", "id": "input_1"},
                            {"type": "TEXT", "value": " = "},
                            {"type": "INPUT", "id": "input_2"}
                        ],
                        "inputs": [
                            {"id": "input_1", "inputType": "NUMBER", "correctAnswers": ["3"]},
                            {"id": "input_2", "inputType": "NUMBER", "correctAnswers": ["8"]}
                        ]
                    }
                }
                """;
        QuestionIds ids = createAndPublish(json);

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(), "{\"answers\": {\"input_1\": \"3\", \"input_2\": \"8\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.earnedPoints").value(10))
                .andExpect(jsonPath("$.inputResults.input_1").value(true))
                .andExpect(jsonPath("$.inputResults.input_2").value(true));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(), "{\"answers\": {\"input_1\": \"3\", \"input_2\": \"9\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(false))
                .andExpect(jsonPath("$.earnedPoints").value(5))
                .andExpect(jsonPath("$.inputResults.input_1").value(true))
                .andExpect(jsonPath("$.inputResults.input_2").value(false));
    }

    // ====================== Answer validation ======================

    @Test
    void answerWithExtraId_fails() throws Exception {
        QuestionIds ids = createAndPublish(SINGLE_INPUT_QUESTION_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(), "{\"answers\": {\"input_1\": \"2\", \"input_999\": \"8\"}}")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void answerWithMissingId_fails() throws Exception {
        String json = """
                {
                    "title": "Two inputs",
                    "questionText": "5 + ___ = ___",
                    "questionType": "INPUT",
                    "difficultyLevel": 2,
                    "points": 10,
                    "subjectId": 1,
                    "topicId": 1,
                    "chapterId": 1,
                    "options": [],
                    "content": {
                        "content": [
                            {"type": "INPUT", "id": "input_1"},
                            {"type": "INPUT", "id": "input_2"}
                        ],
                        "inputs": [
                            {"id": "input_1", "inputType": "NUMBER", "correctAnswers": ["3"]},
                            {"id": "input_2", "inputType": "NUMBER", "correctAnswers": ["8"]}
                        ]
                    }
                }
                """;
        QuestionIds ids = createAndPublish(json);

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(), "{\"answers\": {\"input_1\": \"3\"}}")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void answerOnDraftVersion_conflict() throws Exception {
        String questionId = createQuestion(SINGLE_INPUT_QUESTION_TEMPLATE.formatted(exerciseId))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode node = objectMapper.readTree(questionId);
        UUID versionId = UUID.fromString(node.get("currentVersion").get("id").asText());

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", versionId)
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(versionId, "{\"answers\": {\"input_1\": \"2\"}}")))
                .andExpect(status().isConflict());
    }

    @Test
    void answerOnNonInputQuestion_fails() throws Exception {
        String json = """
                {
                    "title": "Choice",
                    "questionText": "2+2?",
                    "questionType": "SINGLE_CHOICE",
                    "difficultyLevel": 2,
                    "points": 10,
                    "subjectId": 1,
                    "topicId": 1,
                    "chapterId": 1,
                    "options": [
                        {"text": "4", "correct": true, "orderNumber": 1},
                        {"text": "5", "correct": false, "orderNumber": 2}
                    ]
                }
                """;
        QuestionIds ids = createAndPublish(json);

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(), "{\"answers\": {\"input_1\": \"2\"}}")))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/v1/questions/{questionId}/student", ids.questionId())
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void userWithoutAnswerPermission_cannotAnswer() throws Exception {
        QuestionIds ids = createAndPublish(SINGLE_INPUT_QUESTION_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(contentManagerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(), "{\"answers\": {\"input_1\": \"2\"}}")))
                .andExpect(status().isForbidden());
    }

    // ====================== Version-safe grading ======================

    @Test
    void publishedNewVersion_oldAttemptsStayGradedBySnapshot() throws Exception {
        QuestionIds v1 = createAndPublish(SINGLE_INPUT_QUESTION_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", v1.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(v1.versionId(), "{\"answers\": {\"input_1\": \"2\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(true));

        mockMvc.perform(post("/api/v1/questions/{questionId}/versions", v1.questionId())
                        .header("Authorization", bearer(contentManagerToken)))
                .andExpect(status().isCreated());

        JsonNode question = objectMapper.readTree(mockMvc.perform(
                        get("/api/v1/questions/{id}", v1.questionId())
                                .header("Authorization", bearer(contentManagerToken)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());

        UUID draftId = UUID.fromString(question.get("currentVersion").get("id").asText());
        long expectedVersion = question.get("currentVersion").get("version").asLong();

        String updateJson = """
                {
                    "title": "Simple addition v2",
                    "questionText": "10 + ___ = 15",
                    "explanation": "10 + 5 = 15",
                    "questionType": "INPUT",
                    "difficultyLevel": 2,
                    "points": 10,
                    "subjectId": 1,
                    "topicId": 1,
                    "chapterId": 1,
                    "tagIds": [],
                    "options": [],
                    "content": {
                        "content": [
                            {"type": "TEXT", "value": "10 + "},
                            {"type": "INPUT", "id": "input_1"},
                            {"type": "TEXT", "value": " = 15"}
                        ],
                        "inputs": [
                            {"id": "input_1", "inputType": "NUMBER", "correctAnswers": ["5"]}
                        ]
                    },
                    "expectedVersion": %d
                }
                """.formatted(expectedVersion);

        mockMvc.perform(put("/api/v1/questions/{questionId}/versions/{versionId}", v1.questionId(), draftId)
                        .header("Authorization", bearer(contentManagerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.content.inputs[0].correctAnswers[0]").value("5"));

        mockMvc.perform(post("/api/v1/questions/{questionId}/versions/{versionId}/publish",
                        v1.questionId(), draftId)
                .header("Authorization", bearer(contentManagerToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.status").value("PUBLISHED"));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", draftId)
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(draftId, "{\"answers\": {\"input_1\": \"5\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(true));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", draftId)
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(draftId, "{\"answers\": {\"input_1\": \"2\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(false));

        List<QuestionAttemptEntity> v1Attempts =
                questionAttemptRepository.findByStudentIdAndQuestionVersionId(student.getId(), v1.versionId());
        assertEquals(1, v1Attempts.size());
        assertTrue(v1Attempts.get(0).getSnapshotJson().contains("\"correctAnswers\":[\"2\"]"),
                "v1 attempt must keep the v1 evaluation contract in snapshot");
        assertTrue(v1Attempts.get(0).getCorrect());
        assertEquals(10, v1Attempts.get(0).getEarnedPoints());

        List<QuestionAttemptEntity> v2Attempts =
                questionAttemptRepository.findByStudentIdAndQuestionVersionId(student.getId(), draftId);
        assertEquals(2, v2Attempts.size());
        assertTrue(v2Attempts.stream().allMatch(a -> a.getSnapshotJson().contains("\"correctAnswers\":[\"5\"]")),
                "all v2 attempts must keep the v2 evaluation contract in snapshot");
    }

    // ====================== Helpers ======================

    private ResultActions createQuestion(String json) throws Exception {
        // Inject exerciseId into JSON if not already present
        String body;
        if (!json.contains("\"exerciseId\"")) {
            body = json.replaceFirst("\\{", "{\n    \"exerciseId\": " + exerciseId + ",");
        } else {
            body = json;
        }
        return mockMvc.perform(post("/api/v1/questions")
                .header("Authorization", bearer(contentManagerToken))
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
                .header("Authorization", bearer(contentManagerToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.status").value("PUBLISHED"));

        return new QuestionIds(questionId, versionId);
    }

    private record QuestionIds(UUID questionId, UUID versionId) {
    }
}