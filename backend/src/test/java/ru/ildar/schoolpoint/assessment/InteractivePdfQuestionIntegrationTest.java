package ru.ildar.schoolpoint.assessment;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RolePermissionEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCategory;
import ru.ildar.schoolpoint.authorization.security.model.PermissionDomain;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Regression test for INTERACTIVE_PDF question type.
 *
 * <p>Verifies that INTERACTIVE_PDF behaves as content-less type:
 * content is stored in pdf_exercise_documents, not in question_version.content_json.
 * Title updates must succeed without content validation, optimistic locking must work,
 * and publish must succeed without content_json.
 */
class InteractivePdfQuestionIntegrationTest extends BaseIntegrationTest {

    private static final String CONTENT_EMAIL = "interactive-pdf@test.com";
    private static final String CONTENT_PASSWORD = "content123";

    private String contentManagerToken;
    private String exerciseId;
    private Long contentManagerUserId;

    @Autowired
    private PermissionRepository permissionRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private RolePermissionRepository rolePermissionRepository;

    @Autowired
    private EntityManager entityManager;

    @BeforeEach
    void setUp() throws Exception {
        UserEntity contentManager = testUserFactory.createUserWithEmailAndUsername(
                CONTENT_EMAIL, "interactive-pdf", CONTENT_PASSWORD, "Content Manager", RoleCode.CONTENT_MANAGER);
        contentManagerUserId = contentManager.getId();
        ensurePermissionsForContentManager();
        // Re-login after granting permissions so JWT contains new authorities
        contentManagerToken = identityTestHelper.loginAndGetToken(CONTENT_EMAIL, CONTENT_PASSWORD);
        exerciseId = createTestExercise();
    }

    private void ensurePermissionsForContentManager() {
        String[] codes = {
                "EXERCISE_CREATE", "EXERCISE_VIEW", "EXERCISE_EDIT",
                "QUESTION_CREATE", "QUESTION_VIEW", "QUESTION_EDIT",
                "QUESTION_PUBLISH", "QUESTION_DELETE"
        };
        for (String code : codes) {
            PermissionEntity perm = permissionRepository.findByCode(code).orElseGet(() -> {
                PermissionEntity p = new PermissionEntity();
                p.setCode(code);
                p.setName(code);
                p.setShortDescription(code);
                p.setLongDescription(code);
                p.setCategory(PermissionCategory.CURRICULUM);
                p.setDomain(PermissionDomain.CURRICULUM);
                p.setActive(true);
                p.setAssignable(true);
                p.setDeprecated(false);
                return permissionRepository.save(p);
            });
            RoleEntity role = roleRepository.findByCode(RoleCode.CONTENT_MANAGER).orElseThrow();
            boolean exists = rolePermissionRepository.existsById(
                    new ru.ildar.schoolpoint.authorization.security.entity.RolePermissionId(role.getId(), perm.getId()));
            if (!exists) {
                rolePermissionRepository.save(new RolePermissionEntity(role, perm));
            }
        }
    }

    private String bearer() {
        return identityTestHelper.bearer(contentManagerToken);
    }

    @Test
    @DisplayName("INTERACTIVE_PDF: create and update title succeeds without content validation")
    void interactivePdf_updateTitle_Success() throws Exception {
        String createJson = """
                {
                    "title": "Интерактивный PDF: test.pdf",
                    "questionText": "Интерактивный PDF с 3 стр. и 36 полями",
                    "questionType": "INTERACTIVE_PDF",
                    "difficultyLevel": 1,
                    "points": 10,
                    "exerciseId": %s
                }
                """.formatted(exerciseId);

        String createResponse = mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createJson))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.currentVersion.questionType").value("INTERACTIVE_PDF"))
                .andExpect(jsonPath("$.currentVersion.content").doesNotExist())
                .andReturn().getResponse().getContentAsString();

        JsonNode node = objectMapper.readTree(createResponse);
        String questionId = node.get("id").asText();
        String versionId = node.get("currentVersion").get("id").asText();
        long version = node.get("currentVersion").get("version").asLong();

        String updateJson = """
                {
                    "title": "Вопрос 2",
                    "questionText": "Интерактивный PDF с 3 стр. и 36 полями",
                    "questionType": "INTERACTIVE_PDF",
                    "difficultyLevel": 3,
                    "points": 10,
                    "tagIds": [],
                    "options": [],
                    "expectedVersion": %d
                }
                """.formatted(version);

        mockMvc.perform(put("/api/v1/questions/{questionId}/versions/{versionId}", questionId, versionId)
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.title").value("Вопрос 2"))
                .andExpect(jsonPath("$.currentVersion.questionType").value("INTERACTIVE_PDF"))
                .andExpect(jsonPath("$.currentVersion.difficultyLevel").value(3))
                .andExpect(jsonPath("$.currentVersion.points").value(10))
                .andExpect(jsonPath("$.currentVersion.content").isEmpty());

        QuestionResponse afterFirstUpdate = getQuestion(questionId);
        String secondUpdate = """
                {
                    "title": "Заполнение пропусков",
                    "questionText": "Интерактивный PDF с 3 стр. и 36 полями",
                    "questionType": "INTERACTIVE_PDF",
                    "difficultyLevel": 3,
                    "points": 10,
                    "tagIds": [],
                    "options": [],
                    "expectedVersion": %d
                }
                """.formatted(afterFirstUpdate.currentVersion().version());

        mockMvc.perform(put("/api/v1/questions/{questionId}/versions/{versionId}", questionId, versionId)
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(secondUpdate))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.title").value("Заполнение пропусков"));

        mockMvc.perform(get("/api/v1/questions")
                        .header("Authorization", bearer())
                        .param("exerciseId", exerciseId)
                        .param("size", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].currentVersion.title").value("Заполнение пропусков"))
                .andExpect(jsonPath("$.content[0].currentVersion.questionType").value("INTERACTIVE_PDF"));
    }

    @Test
    @DisplayName("INTERACTIVE_PDF: wrong expectedVersion returns 409 BUSINESS_CONFLICT")
    void interactivePdf_optimisticLocking_Conflict() throws Exception {
        String questionId = createInteractivePdfQuestion();
        QuestionResponse response = getQuestion(questionId);
        UUID versionId = response.currentVersion().id();

        String json = """
                {
                    "title": "Conflict test",
                    "questionText": "Интерактивный PDF с 3 стр. и 36 полями",
                    "questionType": "INTERACTIVE_PDF",
                    "difficultyLevel": 3,
                    "points": 10,
                    "tagIds": [],
                    "options": [],
                    "expectedVersion": 999
                }
                """;

        mockMvc.perform(put("/api/v1/questions/{questionId}/versions/{versionId}", questionId, versionId)
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("BUSINESS_CONFLICT"));
    }

    @Test
    @DisplayName("INTERACTIVE_PDF: publish succeeds without content_json")
    void interactivePdf_publish_Success() throws Exception {
        String questionId = createInteractivePdfQuestion();
        QuestionResponse response = getQuestion(questionId);
        UUID versionId = response.currentVersion().id();

        mockMvc.perform(post("/api/v1/questions/{questionId}/versions/{versionId}/publish", questionId, versionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentVersion.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.currentVersion.questionType").value("INTERACTIVE_PDF"))
                .andExpect(jsonPath("$.currentVersion.content").isEmpty());
    }

    @Test
    @DisplayName("INTERACTIVE_PDF: publish with DRAFT_REQUIRED check (second publish fails)")
    void interactivePdf_publish_SecondTime_Conflict() throws Exception {
        String questionId = createInteractivePdfQuestion();
        QuestionResponse response = getQuestion(questionId);
        UUID versionId = response.currentVersion().id();

        mockMvc.perform(post("/api/v1/questions/{questionId}/versions/{versionId}/publish", questionId, versionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/questions/{questionId}/versions/{versionId}/publish", questionId, versionId)
                        .header("Authorization", bearer()))
                .andExpect(status().isConflict());
    }

    private String createInteractivePdfQuestion() throws Exception {
        String json = """
                {
                    "title": "Интерактивный PDF: test.pdf",
                    "questionText": "Интерактивный PDF с 3 стр. и 36 полями",
                    "questionType": "INTERACTIVE_PDF",
                    "difficultyLevel": 1,
                    "points": 10,
                    "exerciseId": %s
                }
                """.formatted(exerciseId);

        String response = mockMvc.perform(post("/api/v1/questions")
                        .header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("id").asText();
    }

    private QuestionResponse getQuestion(String id) throws Exception {
        String response = mockMvc.perform(get("/api/v1/questions/{id}", id)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readValue(response, QuestionResponse.class);
    }

    private String createTestExercise() {
        String code = "EXC-TEST-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        Exercise exercise = new Exercise(
                code,
                "Test Exercise PDF",
                "Exercise for INTERACTIVE_PDF tests",
                ExerciseType.TASK,
                10,
                20,
                null,
                null,
                contentManagerUserId);
        entityManager.persist(exercise);
        entityManager.flush();
        return exercise.getId().toString();
    }
}
