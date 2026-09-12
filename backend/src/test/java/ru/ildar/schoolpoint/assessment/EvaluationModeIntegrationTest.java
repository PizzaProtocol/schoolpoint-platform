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

class EvaluationModeIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String CONTENT_EMAIL = "ev-content@test.com";
    private static final String CONTENT_PASSWORD = "content123";
    private static final String STUDENT_EMAIL = "ev-student@test.com";
    private static final String STUDENT_PASSWORD = "student123";

    private String contentManagerToken;
    private String studentToken;
    private UserEntity student;
    private String exerciseId;

    @Autowired
    private QuestionAttemptRepository questionAttemptRepository;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createUserWithEmailAndUsername(
                CONTENT_EMAIL, "ev-content", CONTENT_PASSWORD, "EV Content Manager", RoleCode.CONTENT_MANAGER);
        student = testUserFactory.createStudent(STUDENT_EMAIL, STUDENT_PASSWORD);
        userPermissionService.assignPermission(student.getId(), PermissionCode.QUESTION_ANSWER, student.getId());

        contentManagerToken = identityTestHelper.loginAndGetToken(CONTENT_EMAIL, CONTENT_PASSWORD);
        studentToken = identityTestHelper.loginAndGetToken(STUDENT_EMAIL, STUDENT_PASSWORD);
        exerciseId = createTestExercise();
    }

    @Autowired
    private UserPermissionService userPermissionService;

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }

    private String createTestExercise() throws Exception {
        String exerciseJson = """
                {
                    "title": "Evaluation Mode Test Exercise",
                    "description": "Testing evaluation modes",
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

    private record QuestionIds(UUID questionId, UUID versionId) {}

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

    // ══════════════════════════════════════════════════════════════════════
    //  TEMPLATES
    // ══════════════════════════════════════════════════════════════════════

    private static final String ALL_IMMEDIATE_TEMPLATE = """
            {
                "title": "All IMMEDIATE",
                "questionText": "Vvedite chislo",
                "questionType": "FILL_GAPS",
                "difficultyLevel": 2,
                "points": 10,
                "exerciseId": %s,
                "tagIds": [],
                "options": [],
                "content": {
                    "content": [
                        {"type": "TEXT", "value": "Chislo: "},
                        {"type": "INPUT", "id": "gap-1"},
                        {"type": "TEXT", "value": "."}
                    ],
                    "inputs": [
                        {
                            "id": "gap-1",
                            "inputType": "NUMBER",
                            "correctAnswers": ["42"],
                            "evaluationMode": "IMMEDIATE"
                        }
                    ]
                }
            }
            """;

    private static final String ALL_DEFERRED_TEMPLATE = """
            {
                "title": "All DEFERRED",
                "questionText": "Vvedite stolitsu",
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
                        {"type": "TEXT", "value": "."}
                    ],
                    "inputs": [
                        {
                            "id": "gap-1",
                            "inputType": "TEXT",
                            "correctAnswers": ["Moscow"],
                            "evaluationMode": "DEFERRED"
                        }
                    ]
                }
            }
            """;

    private static final String ALL_NO_EVALUATION_TEMPLATE = """
            {
                "title": "All NO_EVALUATION",
                "questionText": "Vvedite svoe mnenie",
                "questionType": "FILL_GAPS",
                "difficultyLevel": 1,
                "points": 10,
                "exerciseId": %s,
                "tagIds": [],
                "options": [],
                "content": {
                    "content": [
                        {"type": "TEXT", "value": "Mnenie: "},
                        {"type": "INPUT", "id": "gap-1"},
                        {"type": "TEXT", "value": "."}
                    ],
                    "inputs": [
                        {
                            "id": "gap-1",
                            "inputType": "TEXT",
                            "correctAnswers": [],
                            "evaluationMode": "NO_EVALUATION"
                        }
                    ]
                }
            }
            """;

    private static final String MIXED_IMMEDIATE_DEFERRED_TEMPLATE = """
            {
                "title": "Mixed modes",
                "questionText": "Fill in the blanks",
                "questionType": "FILL_GAPS",
                "difficultyLevel": 3,
                "points": 10,
                "exerciseId": %s,
                "tagIds": [],
                "options": [],
                "content": {
                    "content": [
                        {"type": "TEXT", "value": "Name: "},
                        {"type": "INPUT", "id": "gap-1"},
                        {"type": "TEXT", "value": ", number: "},
                        {"type": "INPUT", "id": "gap-2"},
                        {"type": "TEXT", "value": "."}
                    ],
                    "inputs": [
                        {
                            "id": "gap-1",
                            "inputType": "TEXT",
                            "correctAnswers": ["Alice"],
                            "evaluationMode": "IMMEDIATE"
                        },
                        {
                            "id": "gap-2",
                            "inputType": "NUMBER",
                            "correctAnswers": ["100"],
                            "evaluationMode": "DEFERRED"
                        }
                    ]
                }
            }
            """;

    private static final String MIXED_IMMEDIATE_NO_EVAL_TEMPLATE = """
            {
                "title": "Mixed IMMEDIATE + NO_EVALUATION",
                "questionText": "Fill blanks",
                "questionType": "FILL_GAPS",
                "difficultyLevel": 2,
                "points": 10,
                "exerciseId": %s,
                "tagIds": [],
                "options": [],
                "content": {
                    "content": [
                        {"type": "TEXT", "value": "Answer: "},
                        {"type": "INPUT", "id": "gap-1"},
                        {"type": "TEXT", "value": ", comment: "},
                        {"type": "INPUT", "id": "gap-2"},
                        {"type": "TEXT", "value": "."}
                    ],
                    "inputs": [
                        {
                            "id": "gap-1",
                            "inputType": "NUMBER",
                            "correctAnswers": ["7"],
                            "evaluationMode": "IMMEDIATE"
                        },
                        {
                            "id": "gap-2",
                            "inputType": "TEXT",
                            "correctAnswers": [],
                            "evaluationMode": "NO_EVALUATION"
                        }
                    ]
                }
            }
            """;

    private static final String DEFERRED_THREE_GAPS_TEMPLATE = """
            {
                "title": "Three deferred gaps",
                "questionText": "Zapolnite tri propuska",
                "questionType": "FILL_GAPS",
                "difficultyLevel": 3,
                "points": 9,
                "exerciseId": %s,
                "tagIds": [],
                "options": [],
                "content": {
                    "content": [
                        {"type": "TEXT", "value": "A: "},
                        {"type": "INPUT", "id": "g1"},
                        {"type": "TEXT", "value": ", B: "},
                        {"type": "INPUT", "id": "g2"},
                        {"type": "TEXT", "value": ", C: "},
                        {"type": "INPUT", "id": "g3"},
                        {"type": "TEXT", "value": "."}
                    ],
                    "inputs": [
                        {
                            "id": "g1",
                            "inputType": "TEXT",
                            "correctAnswers": ["one"],
                            "evaluationMode": "DEFERRED"
                        },
                        {
                            "id": "g2",
                            "inputType": "TEXT",
                            "correctAnswers": ["two"],
                            "evaluationMode": "DEFERRED"
                        },
                        {
                            "id": "g3",
                            "inputType": "TEXT",
                            "correctAnswers": ["three"],
                            "evaluationMode": "DEFERRED"
                        }
                    ]
                }
            }
            """;

    // ══════════════════════════════════════════════════════════════════════
    //  DEFERRED MODE
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void deferredMode_correctAnswer_evaluatedButHidden() throws Exception {
        QuestionIds ids = createAndPublish(ALL_DEFERRED_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Moscow\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.evaluationStatus").value("PENDING"))
                .andExpect(jsonPath("$.inputStatuses.gap-1").value("HIDDEN"))
                .andExpect(jsonPath("$.correct").doesNotExist())
                .andExpect(jsonPath("$.earnedPoints").doesNotExist())
                .andExpect(jsonPath("$.maxPoints").value(10));
    }

    @Test
    void deferredMode_wrongAnswer_evaluatedButHidden() throws Exception {
        QuestionIds ids = createAndPublish(ALL_DEFERRED_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Berlin\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.evaluationStatus").value("PENDING"))
                .andExpect(jsonPath("$.inputStatuses.gap-1").value("HIDDEN"))
                .andExpect(jsonPath("$.correct").doesNotExist())
                .andExpect(jsonPath("$.earnedPoints").doesNotExist());
    }

    @Test
    void deferredMode_persistsRealScoreInternally() throws Exception {
        QuestionIds ids = createAndPublish(ALL_DEFERRED_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Moscow\"}}")))
                .andExpect(status().isOk());

        List<QuestionAttemptEntity> attempts =
                questionAttemptRepository.findByStudentIdAndQuestionVersionId(student.getId(), ids.versionId());
        assertEquals(1, attempts.size());

        QuestionAttemptEntity attempt = attempts.get(0);
        assertTrue(attempt.getCorrect(), "deferred correct answer must be persisted as correct");
        assertEquals(10, attempt.getEarnedPoints(), "deferred score must be persisted");
        assertTrue(attempt.getSnapshotJson().contains("Moscow"), "snapshot must contain correct answers");
        assertTrue(attempt.getAnswerJson().contains("Moscow"), "answer must be persisted");
    }

    @Test
    void deferredMode_wrong_persistsZeroScore() throws Exception {
        QuestionIds ids = createAndPublish(ALL_DEFERRED_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Berlin\"}}")))
                .andExpect(status().isOk());

        List<QuestionAttemptEntity> attempts =
                questionAttemptRepository.findByStudentIdAndQuestionVersionId(student.getId(), ids.versionId());
        assertEquals(1, attempts.size());

        QuestionAttemptEntity attempt = attempts.get(0);
        assertFalse(attempt.getCorrect(), "deferred wrong answer must be persisted as incorrect");
        assertEquals(0, attempt.getEarnedPoints());
    }

    @Test
    void deferredMode_multipleGaps_partialScore_persistsCorrectly() throws Exception {
        QuestionIds ids = createAndPublish(DEFERRED_THREE_GAPS_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"g1\": \"one\", \"g2\": \"TWO\", \"g3\": \"wrong\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.evaluationStatus").value("PENDING"))
                .andExpect(jsonPath("$.inputStatuses.g1").value("HIDDEN"))
                .andExpect(jsonPath("$.inputStatuses.g2").value("HIDDEN"))
                .andExpect(jsonPath("$.inputStatuses.g3").value("HIDDEN"))
                .andExpect(jsonPath("$.correct").doesNotExist())
                .andExpect(jsonPath("$.earnedPoints").doesNotExist());

        List<QuestionAttemptEntity> attempts =
                questionAttemptRepository.findByStudentIdAndQuestionVersionId(student.getId(), ids.versionId());
        assertEquals(1, attempts.size());

        QuestionAttemptEntity attempt = attempts.get(0);
        assertFalse(attempt.getCorrect(), "2/3 correct is not all correct");
        assertEquals(6, attempt.getEarnedPoints(), "2/3 of 9 = 6 points");
    }

    @Test
    void deferredMode_studentView_showsEffectiveEvaluationMode() throws Exception {
        QuestionIds ids = createAndPublish(ALL_DEFERRED_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(get("/api/v1/questions/{questionId}/student", ids.questionId())
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.inputs[0].id").value("gap-1"))
                .andExpect(jsonPath("$.inputs[0].effectiveEvaluationMode").value("DEFERRED"));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  NO_EVALUATION MODE
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void noEvaluationMode_statusIsNotEvaluated() throws Exception {
        QuestionIds ids = createAndPublish(ALL_NO_EVALUATION_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"anything goes here\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.evaluationStatus").value("NOT_EVALUATED"))
                .andExpect(jsonPath("$.inputStatuses.gap-1").value("NOT_EVALUATED"))
                .andExpect(jsonPath("$.correct").doesNotExist())
                .andExpect(jsonPath("$.earnedPoints").doesNotExist())
                .andExpect(jsonPath("$.maxPoints").value(10));
    }

    @Test
    void noEvaluationMode_persistsZeroScore() throws Exception {
        QuestionIds ids = createAndPublish(ALL_NO_EVALUATION_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"any answer\"}}")))
                .andExpect(status().isOk());

        List<QuestionAttemptEntity> attempts =
                questionAttemptRepository.findByStudentIdAndQuestionVersionId(student.getId(), ids.versionId());
        assertEquals(1, attempts.size());

        QuestionAttemptEntity attempt = attempts.get(0);
        assertFalse(attempt.getCorrect(), "NO_EVALUATION must not be marked correct");
        assertEquals(0, attempt.getEarnedPoints(), "NO_EVALUATION must earn 0 points");
        assertTrue(attempt.getSnapshotJson().contains("gap-1"), "snapshot must still be persisted");
    }

    @Test
    void noEvaluationMode_studentView_showsMode() throws Exception {
        QuestionIds ids = createAndPublish(ALL_NO_EVALUATION_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(get("/api/v1/questions/{questionId}/student", ids.questionId())
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.inputs[0].id").value("gap-1"))
                .andExpect(jsonPath("$.inputs[0].effectiveEvaluationMode").value("NO_EVALUATION"));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  MIXED MODES
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void mixedImmediateDeferred_aggregateIsPending() throws Exception {
        QuestionIds ids = createAndPublish(MIXED_IMMEDIATE_DEFERRED_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Alice\", \"gap-2\": \"100\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.evaluationStatus").value("PENDING"))
                .andExpect(jsonPath("$.inputStatuses.gap-1").value("CORRECT"))
                .andExpect(jsonPath("$.inputStatuses.gap-2").value("HIDDEN"))
                .andExpect(jsonPath("$.correct").doesNotExist())
                .andExpect(jsonPath("$.earnedPoints").doesNotExist());
    }

    @Test
    void mixedImmediateDeferred_persistsRealScores() throws Exception {
        QuestionIds ids = createAndPublish(MIXED_IMMEDIATE_DEFERRED_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Alice\", \"gap-2\": \"100\"}}")))
                .andExpect(status().isOk());

        List<QuestionAttemptEntity> attempts =
                questionAttemptRepository.findByStudentIdAndQuestionVersionId(student.getId(), ids.versionId());
        assertEquals(1, attempts.size());

        QuestionAttemptEntity attempt = attempts.get(0);
        assertTrue(attempt.getCorrect(), "all correct must be persisted as correct");
        assertEquals(10, attempt.getEarnedPoints());
    }

    @Test
    void mixedImmediateDeferred_oneWrong_persistsPartialScore() throws Exception {
        QuestionIds ids = createAndPublish(MIXED_IMMEDIATE_DEFERRED_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"Alice\", \"gap-2\": \"0\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.evaluationStatus").value("PENDING"))
                .andExpect(jsonPath("$.inputStatuses.gap-1").value("CORRECT"))
                .andExpect(jsonPath("$.inputStatuses.gap-2").value("HIDDEN"));

        List<QuestionAttemptEntity> attempts =
                questionAttemptRepository.findByStudentIdAndQuestionVersionId(student.getId(), ids.versionId());
        assertEquals(1, attempts.size());

        QuestionAttemptEntity attempt = attempts.get(0);
        assertFalse(attempt.getCorrect(), "not all correct");
        assertEquals(5, attempt.getEarnedPoints(), "1/2 of 10 = 5 points");
    }

    @Test
    void mixedImmediateNoEval_aggregateIsEvaluated() throws Exception {
        QuestionIds ids = createAndPublish(MIXED_IMMEDIATE_NO_EVAL_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"7\", \"gap-2\": \"my comment\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.evaluationStatus").value("EVALUATED"))
                .andExpect(jsonPath("$.inputStatuses.gap-1").value("CORRECT"))
                .andExpect(jsonPath("$.inputStatuses.gap-2").value("NOT_EVALUATED"))
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.earnedPoints").value(10));
    }

    @Test
    void mixedImmediateNoEval_wrongAnswer_evaluatedWithZero() throws Exception {
        QuestionIds ids = createAndPublish(MIXED_IMMEDIATE_NO_EVAL_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"0\", \"gap-2\": \"anything\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.evaluationStatus").value("EVALUATED"))
                .andExpect(jsonPath("$.inputStatuses.gap-1").value("INCORRECT"))
                .andExpect(jsonPath("$.inputStatuses.gap-2").value("NOT_EVALUATED"))
                .andExpect(jsonPath("$.correct").value(false))
                .andExpect(jsonPath("$.earnedPoints").value(0));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  IMMEDIATE MODE (BASELINE — should work as before)
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void immediateMode_correctAnswer_evaluated() throws Exception {
        QuestionIds ids = createAndPublish(ALL_IMMEDIATE_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"42\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.evaluationStatus").value("EVALUATED"))
                .andExpect(jsonPath("$.inputStatuses.gap-1").value("CORRECT"))
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.earnedPoints").value(10));
    }

    @Test
    void immediateMode_wrongAnswer_evaluated() throws Exception {
        QuestionIds ids = createAndPublish(ALL_IMMEDIATE_TEMPLATE.formatted(exerciseId));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(),
                                "{\"answers\": {\"gap-1\": \"0\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.evaluationStatus").value("EVALUATED"))
                .andExpect(jsonPath("$.inputStatuses.gap-1").value("INCORRECT"))
                .andExpect(jsonPath("$.correct").value(false))
                .andExpect(jsonPath("$.earnedPoints").value(0));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  INPUT REGRESSION
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void inputType_defaultModeIsImmediate() throws Exception {
        String inputJson = """
                {
                    "title": "INPUT regression eval mode",
                    "questionText": "2 + 2 = ?",
                    "questionType": "INPUT",
                    "difficultyLevel": 1,
                    "points": 5,
                    "exerciseId": %s,
                    "tagIds": [],
                    "options": [],
                    "content": {
                        "content": [
                            {"type": "TEXT", "value": "2 + 2 = "},
                            {"type": "INPUT", "id": "input_1"},
                            {"type": "TEXT", "value": ""}
                        ],
                        "inputs": [
                            {"id": "input_1", "inputType": "NUMBER", "correctAnswers": ["4"]}
                        ]
                    }
                }
                """.formatted(exerciseId);

        QuestionIds ids = createAndPublish(inputJson);

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", ids.versionId())
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerBody(ids.versionId(), "{\"answers\": {\"input_1\": \"4\"}}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.evaluationStatus").value("EVALUATED"))
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.earnedPoints").value(5));
    }
}
