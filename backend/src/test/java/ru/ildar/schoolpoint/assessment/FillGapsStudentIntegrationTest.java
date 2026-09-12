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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FillGapsStudentIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String CONTENT_EMAIL = "fgs-content@test.com";
    private static final String CONTENT_PASSWORD = "content123";
    private static final String STUDENT_EMAIL = "fgs-student@test.com";
    private static final String STUDENT_PASSWORD = "student123";
    private static final String UNAUTHORIZED_EMAIL = "fgs-unauth@test.com";
    private static final String UNAUTHORIZED_PASSWORD = "unauth123";

    private String contentManagerToken;
    private String studentToken;
    private String unauthorizedToken;
    private UserEntity student;
    private String exerciseId;

    @Autowired
    private QuestionAttemptRepository questionAttemptRepository;

    @Autowired
    private UserPermissionService userPermissionService;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createUserWithEmailAndUsername(
                CONTENT_EMAIL, "fgs-content", CONTENT_PASSWORD, "FGS Content Manager", RoleCode.CONTENT_MANAGER);
        student = testUserFactory.createStudent(STUDENT_EMAIL, STUDENT_PASSWORD);
        userPermissionService.assignPermission(student.getId(), PermissionCode.QUESTION_ANSWER, student.getId());

        UserEntity unauthorized = testUserFactory.createUserWithEmailAndUsername(
                UNAUTHORIZED_EMAIL, "fgs-unauth", UNAUTHORIZED_PASSWORD, "FGS Unauthorized", RoleCode.STUDENT);

        contentManagerToken = identityTestHelper.loginAndGetToken(CONTENT_EMAIL, CONTENT_PASSWORD);
        studentToken = identityTestHelper.loginAndGetToken(STUDENT_EMAIL, STUDENT_PASSWORD);
        unauthorizedToken = identityTestHelper.loginAndGetToken(UNAUTHORIZED_EMAIL, UNAUTHORIZED_PASSWORD);
        exerciseId = createTestExercise();
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }

    private String createTestExercise() throws Exception {
        String exerciseJson = """
                {
                    "title": "Test Exercise for FILL_GAPS Student",
                    "description": "Fill gaps student test",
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

    private String answerBody(UUID questionVersionId, String answersJson) {
        return "{\"questionVersionId\": \"" + questionVersionId + "\", "
                + answersJson.substring(1, answersJson.length() - 1) + "}";
    }

    private static final String THREE_GAP_TEMPLATE = """
            {
                "title": "Mixed gaps",
                "questionText": "Zapolnite propuski",
                "questionType": "FILL_GAPS",
                "difficultyLevel": 3,
                "points": 10,
                "exerciseId": %s,
                "tagIds": [],
                "options": [],
                "content": {
                    "content": [
                        {"type": "TEXT", "value": "Stolitsa: "},
                        {"type": "INPUT", "id": "gap-1"},
                        {"type": "TEXT", "value": ", chislo: "},
                        {"type": "INPUT", "id": "gap-2"},
                        {"type": "TEXT", "value": ", drob: "},
                        {"type": "INPUT", "id": "gap-3"},
                        {"type": "TEXT", "value": "."}
                    ],
                    "inputs": [
                        {
                            "id": "gap-1",
                            "inputType": "TEXT",
                            "correctAnswers": ["Moscow", "moscow"],
                            "caseSensitive": true,
                            "trimWhitespace": true,
                            "normalizeWhitespace": false,
                            "normalizeYo": false
                        },
                        {
                            "id": "gap-2",
                            "inputType": "NUMBER",
                            "correctAnswers": ["42"],
                            "caseSensitive": false,
                            "trimWhitespace": true,
                            "normalizeWhitespace": false,
                            "normalizeYo": false
                        },
                        {
                            "id": "gap-3",
                            "inputType": "DECIMAL",
                            "correctAnswers": ["3.14"],
                            "caseSensitive": false,
                            "trimWhitespace": true,
                            "normalizeWhitespace": false,
                            "normalizeYo": false
                        }
                    ]
                }
            }
            """;

    private static final String NORMALIZATION_TEMPLATE = """
            {
                "title": "Normalization test",
                "questionText": "Proverka normalizatsii",
                "questionType": "FILL_GAPS",
                "difficultyLevel": 3,
                "points": 10,
                "exerciseId": %s,
                "tagIds": [],
                "options": [],
                "content": {
                    "content": [
                        {"type": "TEXT", "value": "Otvet: "},
                        {"type": "INPUT", "id": "gap-1"},
                        {"type": "TEXT", "value": "."}
                    ],
                    "inputs": [
                        {
                            "id": "gap-1",
                            "inputType": "TEXT",
                            "correctAnswers": ["yozhik"],
                            "caseSensitive": false,
                            "trimWhitespace": true,
                            "normalizeWhitespace": true,
                            "normalizeYo": true
                        }
                    ]
                }
            }
            """;

    private static final String MULTI_ANSWER_TEMPLATE = """
            {
                "title": "Multi answer",
                "questionText": "Vvedite stolitsu",
                "questionType": "FILL_GAPS",
                "difficultyLevel": 3,
                "points": 5,
                "exerciseId": %s,
                "tagIds": [],
                "options": [],
                "content": {
                    "content": [
                        {"type": "TEXT", "value": "Stolitsa: "},
                        {"type": "INPUT", "id": "gap-1"},
                        {"type": "TEXT", "value": "."}
                    ],
                    "inputs": [
                        {
                            "id": "gap-1",
                            "inputType": "TEXT",
                            "correctAnswers": ["Moscow", "moscow"],
                            "caseSensitive": true,
                            "trimWhitespace": true,
                            "normalizeWhitespace": false,
                            "normalizeYo": false
                        }
                    ]
                }
            }
            """;

    private ResultActions createQuestion(String json) throws Exception {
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

    // ══════════════════════════════════════════════════════════════════════
    //  TEST 4 - STUDENT SAFE RESPONSE
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void studentSafeResponse_noSensitiveFields() throws Exception {
        QuestionIds ids = createAndPublish(THREE_GAP_TEMPLATE.formatted(exerciseId));

        String body = mockMvc.perform(get("/api/v1/questions/{questionId}/student", ids.questionId())
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questionVersionId").value(ids.versionId().toString()))
                .andExpect(jsonPath("$.questionText").value("Zapolnite propuski"))
                .andExpect(jsonPath("$.points").value(10))
                .andExpect(jsonPath("$.content.length()").value(7))
                .andExpect(jsonPath("$.inputs.length()").value(3))
                .andExpect(jsonPath("$.inputs[0].id").value("gap-1"))
                .andExpect(jsonPath("$.inputs[0].inputType").value("TEXT"))
                .andExpect(jsonPath("$.inputs[1].id").value("gap-2"))
                .andExpect(jsonPath("$.inputs[1].inputType").value("NUMBER"))
                .andExpect(jsonPath("$.inputs[2].id").value("gap-3"))
                .andExpect(jsonPath("$.inputs[2].inputType").value("DECIMAL"))
                .andReturn().getResponse().getContentAsString();

        assertFalse(body.contains("correctAnswers"), "must not contain correctAnswers");
        assertFalse(body.contains("caseSensitive"), "must not contain caseSensitive");
        assertFalse(body.contains("trimWhitespace"), "must not contain trimWhitespace");
        assertFalse(body.contains("normalizeWhitespace"), "must not contain normalizeWhitespace");
        assertFalse(body.contains("normalizeYo"), "must not contain normalizeYo");
    }

    // ══════════════════════════════════════════════════════════════════════
    //  TEST 5 - TEXT/NUMBER/DECIMAL EVALUATION
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void allCorrect_allGapTypes() throws Exception {
        QuestionIds ids = createAndPublish(THREE_GAP_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Moscow\", \"gap-2\": \"42\", \"gap-3\": \"3.14\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.evaluationStatus").value("EVALUATED"))
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.earnedPoints").value(10))
                .andExpect(jsonPath("$.maxPoints").value(10))
                .andExpect(jsonPath("$.inputStatuses.gap-1").value("CORRECT"))
                .andExpect(jsonPath("$.inputStatuses.gap-2").value("CORRECT"))
                .andExpect(jsonPath("$.inputStatuses.gap-3").value("CORRECT"));
    }

    @Test
    void partialCorrect_mixedTypes() throws Exception {
        QuestionIds ids = createAndPublish(THREE_GAP_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Moscow\", \"gap-2\": \"42\", \"gap-3\": \"9.99\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(false))
                .andExpect(jsonPath("$.earnedPoints").value(7))
                .andExpect(jsonPath("$.inputResults.gap-1").value(true))
                .andExpect(jsonPath("$.inputResults.gap-2").value(true))
                .andExpect(jsonPath("$.inputResults.gap-3").value(false));
    }

    @Test
    void allWrong_earnsZero() throws Exception {
        QuestionIds ids = createAndPublish(THREE_GAP_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Berlin\", \"gap-2\": \"0\", \"gap-3\": \"1.0\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(false))
                .andExpect(jsonPath("$.earnedPoints").value(0))
                .andExpect(jsonPath("$.inputResults.gap-1").value(false))
                .andExpect(jsonPath("$.inputResults.gap-2").value(false))
                .andExpect(jsonPath("$.inputResults.gap-3").value(false));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  TEST 6 - NORMALIZATION
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void normalization_trimWhitespace() throws Exception {
        QuestionIds ids = createAndPublish(NORMALIZATION_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"  yozhik  \"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.inputResults.gap-1").value(true));
    }

    @Test
    void normalization_normalizeYo() throws Exception {
        QuestionIds ids = createAndPublish(NORMALIZATION_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"yozhik\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.inputResults.gap-1").value(true));
    }

    @Test
    void normalization_caseInsensitive() throws Exception {
        QuestionIds ids = createAndPublish(NORMALIZATION_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"YOZHIK\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(true));
    }

    @Test
    void normalization_clientCannotOverrideSettings() throws Exception {
        QuestionIds ids = createAndPublish(NORMALIZATION_TEMPLATE.formatted(exerciseId));

        String body = answerBody(ids.versionId(), "{\"answers\": {\"gap-1\": \"yozhik\"}}");
        assertFalse(body.contains("normalizeYo"), "request must not contain normalizeYo");
        assertFalse(body.contains("trimWhitespace"), "request must not contain trimWhitespace");

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(true));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  TEST 7 - MULTIPLE CORRECT ANSWERS
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void multiAnswer_alternativeAccepted() throws Exception {
        QuestionIds ids = createAndPublish(MULTI_ANSWER_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"moscow\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.inputResults.gap-1").value(true));
    }

    @Test
    void multiAnswer_unrelatedRejected() throws Exception {
        QuestionIds ids = createAndPublish(MULTI_ANSWER_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Piter\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(false))
                .andExpect(jsonPath("$.inputResults.gap-1").value(false));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  TEST 8 - PROPORTIONAL SCORING
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void scoring_allCorrect() throws Exception {
        QuestionIds ids = createAndPublish(THREE_GAP_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Moscow\", \"gap-2\": \"42\", \"gap-3\": \"3.14\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.earnedPoints").value(10))
                .andExpect(jsonPath("$.maxPoints").value(10));
    }

    @Test
    void scoring_oneOfThree() throws Exception {
        QuestionIds ids = createAndPublish(THREE_GAP_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Moscow\", \"gap-2\": \"0\", \"gap-3\": \"1.0\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.earnedPoints").value(3));
    }

    @Test
    void scoring_twoOfThree() throws Exception {
        QuestionIds ids = createAndPublish(THREE_GAP_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Moscow\", \"gap-2\": \"42\", \"gap-3\": \"1.0\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.earnedPoints").value(7));
    }

    @Test
    void scoring_zeroOfThree() throws Exception {
        QuestionIds ids = createAndPublish(THREE_GAP_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Berlin\", \"gap-2\": \"0\", \"gap-3\": \"1.0\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.earnedPoints").value(0));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  TEST 9 - ATTEMPT PERSISTENCE
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void attemptPersistence_snapshotContainsServerContent() throws Exception {
        QuestionIds ids = createAndPublish(THREE_GAP_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Moscow\", \"gap-2\": \"42\", \"gap-3\": \"3.14\"}}")))
                .andExpect(status().isOk());

        List<QuestionAttemptEntity> attempts =
                questionAttemptRepository.findByStudentIdAndQuestionVersionId(student.getId(), ids.versionId());
        assertEquals(1, attempts.size());

        QuestionAttemptEntity attempt = attempts.get(0);
        assertTrue(attempt.getCorrect());
        assertEquals(10, attempt.getEarnedPoints());

        assertTrue(attempt.getAnswerJson().contains("Moscow"));
        assertTrue(attempt.getAnswerJson().contains("42"));
        assertTrue(attempt.getAnswerJson().contains("3.14"));

        String snapshot = attempt.getSnapshotJson();
        assertTrue(snapshot.contains("gap-1"), "snapshot must contain input IDs");
        assertTrue(snapshot.contains("gap-2"), "snapshot must contain input IDs");
        assertTrue(snapshot.contains("gap-3"), "snapshot must contain input IDs");
        assertTrue(snapshot.contains("TEXT"), "snapshot must contain input types");
        assertTrue(snapshot.contains("NUMBER"), "snapshot must contain input types");
        assertTrue(snapshot.contains("DECIMAL"), "snapshot must contain input types");
        assertTrue(snapshot.contains("correctAnswers"), "snapshot must contain correct answers");
        assertTrue(snapshot.contains("Moscow"), "snapshot must contain correct answers from server");
        assertTrue(snapshot.contains("42"), "snapshot must contain correct answers from server");
        assertTrue(snapshot.contains("3.14"), "snapshot must contain correct answers from server");
    }

    // ══════════════════════════════════════════════════════════════════════
    //  TEST 10 - INVALID INPUT IDS
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void submitWithUnknownId_rejected() throws Exception {
        QuestionIds ids = createAndPublish(THREE_GAP_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Moscow\", \"gap-2\": \"42\", \"gap-3\": \"3.14\", \"gap-999\": \"x\"}}")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void submitWithMissingId_rejected() throws Exception {
        QuestionIds ids = createAndPublish(THREE_GAP_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Moscow\"}}")))
                .andExpect(status().isBadRequest());
    }

    // ══════════════════════════════════════════════════════════════════════
    //  TEST 11 - PUBLISHED VERSION ONLY
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void submitOnDraftVersion_conflict() throws Exception {
        String body = createQuestion(THREE_GAP_TEMPLATE.formatted(exerciseId))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        JsonNode node = objectMapper.readTree(body);
        UUID draftVersionId = UUID.fromString(node.get("currentVersion").get("id").asText());

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", draftVersionId)
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(draftVersionId,
                                "{\"answers\": {\"gap-1\": \"Moscow\", \"gap-2\": \"42\", \"gap-3\": \"3.14\"}}")))
                .andExpect(status().isConflict());
    }

    // ══════════════════════════════════════════════════════════════════════
    //  TEST 12 - AUTHORIZATION
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void unauthorizedUser_cannotGetStudentQuestion() throws Exception {
        QuestionIds ids = createAndPublish(THREE_GAP_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(get("/api/v1/questions/{questionId}/student", ids.questionId())
                        .header("Authorization", bearer(unauthorizedToken)))
                .andExpect(status().isForbidden());
    }

    @Test
    void unauthorizedUser_cannotSubmitAnswer() throws Exception {
        QuestionIds ids = createAndPublish(THREE_GAP_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(unauthorizedToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Moscow\", \"gap-2\": \"42\", \"gap-3\": \"3.14\"}}")))
                .andExpect(status().isForbidden());
    }

    // ══════════════════════════════════════════════════════════════════════
    //  TEST 13 - INPUT REGRESSION
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void inputQuestion_studentGetAndAnswer_stillWorks() throws Exception {
        String inputJson = """
                {
                    "title": "INPUT regression",
                    "questionText": "10 + ___ = 12",
                    "questionType": "INPUT",
                    "difficultyLevel": 2,
                    "points": 10,
                    "exerciseId": %s,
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
                """.formatted(exerciseId);

        QuestionIds ids = createAndPublish(inputJson);

        mockMvc.perform(get("/api/v1/questions/{questionId}/student", ids.questionId())
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questionVersionId").value(ids.versionId().toString()))
                .andExpect(jsonPath("$.inputs.length()").value(1))
                .andExpect(jsonPath("$.inputs[0].inputType").value("NUMBER"));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(), "{\"answers\": {\"input_1\": \"2\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.earnedPoints").value(10));
    }
}
