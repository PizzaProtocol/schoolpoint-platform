package ru.ildar.schoolpoint.assessment;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import ru.ildar.schoolpoint.authorization.permission.service.UserPermissionService;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Завершение назначенной работы и раскрытие второго уровня обратной связи.
 *
 * <p>Назначенная работа ученика — упражнение (Exercise), которому принадлежит вопрос.
 * Элементы работы — отвечаемые вопросы упражнения; элемент считается выполненным,
 * когда у ученика есть попытка по нему. Работа завершена, когда выполнены все элементы.
 */
class AssignmentCompletionIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String CONTENT_EMAIL = "completion-content@test.com";
    private static final String CONTENT_PASSWORD = "content123";
    private static final String STUDENT_EMAIL = "completion-student@test.com";
    private static final String STUDENT_PASSWORD = "student123";

    private static final String EXPLANATION = "10 + 2 = 12";

    private String contentManagerToken;
    private String studentToken;
    private String exerciseId;

    @Autowired
    private UserPermissionService userPermissionService;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createUserWithEmailAndUsername(
                CONTENT_EMAIL, "completion-content", CONTENT_PASSWORD, "Content Manager", RoleCode.CONTENT_MANAGER);
        UserEntity student = testUserFactory.createStudent(STUDENT_EMAIL, STUDENT_PASSWORD);
        userPermissionService.assignPermission(student.getId(), PermissionCode.QUESTION_ANSWER, student.getId());
        contentManagerToken = identityTestHelper.loginAndGetToken(CONTENT_EMAIL, CONTENT_PASSWORD);
        studentToken = identityTestHelper.loginAndGetToken(STUDENT_EMAIL, STUDENT_PASSWORD);
        exerciseId = createTestExercise();
    }

    private String createTestExercise() throws Exception {
        String exerciseJson = """
                {
                    "title": "Exercise for assignment completion",
                    "description": "Two INPUT questions",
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

    private String inputQuestionJson(String title, String explanation, String mode) {
        return """
                {
                    "title": "%s",
                    "questionText": "10 + ___ = 12",
                    "explanation": "%s",
                    "questionType": "INPUT",
                    "difficultyLevel": 2,
                    "points": 10,
                    "exerciseId": %s,
                    "subjectId": 1,
                    "topicId": 1,
                    "chapterId": 1,
                    "tagIds": [],
                    "options": [],
                    "answerFeedbackMode": "%s",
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
                """.formatted(title, explanation, exerciseId, mode);
    }

    private QuestionIds createAndPublish(String json) throws Exception {
        String body = mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer(contentManagerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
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

    private String studentQuestion(UUID questionId) throws Exception {
        return mockMvc.perform(get("/api/v1/questions/{questionId}/student", questionId)
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
    }

    private ResultActions answer(UUID versionId, String value) throws Exception {
        return mockMvc.perform(post("/api/v1/questions/{versionId}/answer", versionId)
                .header("Authorization", bearer(studentToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"questionVersionId\": \"%s\", \"answers\": {\"input_1\": \"%s\"}}"
                        .formatted(versionId, value)));
    }

    // ====================== Сценарии ======================

    @Test
    @DisplayName("Незавершённая работа: второй уровень обратной связи закрыт")
    void notCompleted_secondLevelClosed() throws Exception {
        QuestionIds first = createAndPublish(inputQuestionJson("Q1", EXPLANATION, "IMMEDIATE"));
        QuestionIds second = createAndPublish(inputQuestionJson("Q2", EXPLANATION, "IMMEDIATE"));

        String body = studentQuestion(first.questionId());
        assertFalse(body.contains(EXPLANATION), "explanation must not be disclosed before completion");
        org.junit.jupiter.api.Assertions.assertFalse(body.contains("correctAnswers"),
                "student response must never contain correctAnswers");

        // Проверка одного вопроса — не завершение работы.
        answer(first.versionId(), "2").andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentCompleted").value(false))
                .andExpect(jsonPath("$.explanation").doesNotExist());
    }

    @Test
    @DisplayName("Выполнен один вопрос, но остались другие: второй уровень закрыт")
    void partiallyCompleted_secondLevelClosed() throws Exception {
        QuestionIds first = createAndPublish(inputQuestionJson("Q1", EXPLANATION, "IMMEDIATE"));
        QuestionIds second = createAndPublish(inputQuestionJson("Q2", EXPLANATION, "IMMEDIATE"));

        answer(first.versionId(), "2").andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentCompleted").value(false));

        // Второй вопрос ещё не отвечен — работа не завершена.
        String body = studentQuestion(second.questionId());
        assertFalse(body.contains(EXPLANATION), "explanation must not be disclosed before completion");
    }

    @Test
    @DisplayName("Завершён последний элемент: работа завершена, второй уровень раскрыт")
    void lastElementCompleted_secondLevelOpens() throws Exception {
        QuestionIds first = createAndPublish(inputQuestionJson("Q1", EXPLANATION, "IMMEDIATE"));
        QuestionIds second = createAndPublish(inputQuestionJson("Q2", EXPLANATION, "IMMEDIATE"));

        answer(first.versionId(), "2").andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentCompleted").value(false));

        // Ответ, завершающий работу, сразу приносит подтверждённое состояние.
        answer(second.versionId(), "2").andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentCompleted").value(true))
                .andExpect(jsonPath("$.explanation").value(EXPLANATION));
    }

    @Test
    @DisplayName("Повторное открытие работы: состояние завершения сохранено")
    void reopen_afterCompletion_statePreserved() throws Exception {
        QuestionIds first = createAndPublish(inputQuestionJson("Q1", EXPLANATION, "IMMEDIATE"));
        QuestionIds second = createAndPublish(inputQuestionJson("Q2", EXPLANATION, "IMMEDIATE"));

        answer(first.versionId(), "2");
        answer(second.versionId(), "2");

        String body = studentQuestion(second.questionId());
        JsonNode node = objectMapper.readTree(body);
        org.junit.jupiter.api.Assertions.assertTrue(node.get("assignmentCompleted").asBoolean(),
                "completion state must survive reopening the work");
        org.junit.jupiter.api.Assertions.assertEquals(EXPLANATION, node.get("explanation").asText(),
                "the disclosed explanation must be available after reopening the work");
    }

    @Test
    @DisplayName("Неверный ответ не блокирует завершение работы")
    void wrongAnswer_doesNotBlockCompletion() throws Exception {
        QuestionIds first = createAndPublish(inputQuestionJson("Q1", EXPLANATION, "IMMEDIATE"));
        QuestionIds second = createAndPublish(inputQuestionJson("Q2", EXPLANATION, "IMMEDIATE"));

        answer(first.versionId(), "3").andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(false))
                .andExpect(jsonPath("$.assignmentCompleted").value(false));

        answer(second.versionId(), "2").andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentCompleted").value(true))
                .andExpect(jsonPath("$.explanation").value(EXPLANATION));
    }

    @Test
    @DisplayName("Пустой ответ тоже считается попыткой и не блокирует завершение")
    void emptyAnswer_doesNotBlockCompletion() throws Exception {
        QuestionIds first = createAndPublish(inputQuestionJson("Q1", EXPLANATION, "IMMEDIATE"));
        QuestionIds second = createAndPublish(inputQuestionJson("Q2", EXPLANATION, "IMMEDIATE"));

        answer(first.versionId(), "").andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentCompleted").value(false));

        answer(second.versionId(), "2").andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentCompleted").value(true));
    }

    @Test
    @DisplayName("CREATOR_ONLY: авторская обратная связь не раскрывается даже после завершения")
    void creatorOnly_neverDisclosesSecondLevel() throws Exception {
        QuestionIds first = createAndPublish(inputQuestionJson("Q1", EXPLANATION, "CREATOR_ONLY"));
        QuestionIds second = createAndPublish(inputQuestionJson("Q2", EXPLANATION, "CREATOR_ONLY"));

        answer(first.versionId(), "2").andExpect(status().isOk())
                .andExpect(jsonPath("$.evaluationStatus").value("PENDING"))
                .andExpect(jsonPath("$.correct").doesNotExist())
                .andExpect(jsonPath("$.explanation").doesNotExist());

        answer(second.versionId(), "2").andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentCompleted").value(true))
                // CREATOR_ONLY не раскрывает ни вердикт, ни авторскую обратную связь.
                .andExpect(jsonPath("$.evaluationStatus").value("PENDING"))
                .andExpect(jsonPath("$.correct").doesNotExist())
                .andExpect(jsonPath("$.explanation").doesNotExist());

        String body = studentQuestion(second.questionId());
        assertFalse(body.contains(EXPLANATION), "CREATOR_ONLY must never disclose the explanation");
    }

    @Test
    @DisplayName("AFTER_COMPLETION: вердикт и авторская обратная связь — только после завершения работы")
    void afterCompletion_revealsOnlyAfterCompletion() throws Exception {
        QuestionIds first = createAndPublish(inputQuestionJson("Q1", EXPLANATION, "AFTER_COMPLETION"));
        QuestionIds second = createAndPublish(inputQuestionJson("Q2", EXPLANATION, "AFTER_COMPLETION"));

        answer(first.versionId(), "2").andExpect(status().isOk())
                .andExpect(jsonPath("$.evaluationStatus").value("PENDING"))
                .andExpect(jsonPath("$.correct").doesNotExist())
                .andExpect(jsonPath("$.explanation").doesNotExist());

        answer(second.versionId(), "2").andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentCompleted").value(true))
                .andExpect(jsonPath("$.evaluationStatus").value("EVALUATED"))
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.explanation").value(EXPLANATION));
    }

    @Test
    @DisplayName("Эталонный ответ не выдаётся ученику ни до, ни после завершения")
    void referenceAnswer_neverExposed() throws Exception {
        QuestionIds first = createAndPublish(inputQuestionJson("Q1", EXPLANATION, "IMMEDIATE"));
        QuestionIds second = createAndPublish(inputQuestionJson("Q2", EXPLANATION, "IMMEDIATE"));

        assertFalse(studentQuestion(first.questionId()).contains("correctAnswers"));

        answer(first.versionId(), "2");
        answer(second.versionId(), "2");

        String body = studentQuestion(second.questionId());
        assertFalse(body.contains("correctAnswers"),
                "the reference answer must stay on the server even after completion");
        assertTrue(body.contains(EXPLANATION), "the author's explanation is disclosed after completion");
    }

    @Test
    @DisplayName("Чужая работа не влияет на завершение работы ученика")
    void otherStudentsWork_isNotCounted() throws Exception {
        QuestionIds first = createAndPublish(inputQuestionJson("Q1", EXPLANATION, "IMMEDIATE"));
        QuestionIds second = createAndPublish(inputQuestionJson("Q2", EXPLANATION, "IMMEDIATE"));

        answer(first.versionId(), "2").andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentCompleted").value(false));

        // Другой ученик выполняет всю работу — у него работа завершена.
        UserEntity other = testUserFactory.createStudent("completion-other@test.com", "student123");
        userPermissionService.assignPermission(other.getId(), PermissionCode.QUESTION_ANSWER, other.getId());
        String otherToken = identityTestHelper.loginAndGetToken("completion-other@test.com", "student123");

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", first.versionId())
                        .header("Authorization", bearer(otherToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"questionVersionId\": \"%s\", \"answers\": {\"input_1\": \"2\"}}"
                                .formatted(first.versionId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentCompleted").value(false));

        mockMvc.perform(post("/api/v1/questions/{versionId}/answer", second.versionId())
                        .header("Authorization", bearer(otherToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"questionVersionId\": \"%s\", \"answers\": {\"input_1\": \"2\"}}"
                                .formatted(second.versionId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentCompleted").value(true));

        // Работа первого ученика при этом не завершена — попытки другого ученика не засчитываются.
        String body = studentQuestion(second.questionId());
        assertFalse(body.contains(EXPLANATION),
                "another student's attempt must not complete this student's work");
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }

    private record QuestionIds(UUID questionId, UUID versionId) {
    }
}
