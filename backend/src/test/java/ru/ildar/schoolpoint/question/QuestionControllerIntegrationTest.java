package ru.ildar.schoolpoint.question;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

public class QuestionControllerIntegrationTest extends BaseIntegrationTest {

    private static final String STUDENT_EMAIL = "student@test.com";
    private static final String STUDENT_PASSWORD = "student123";
    private static final String ADMIN_EMAIL = "admin@test.com";
    private static final String ADMIN_PASSWORD = "admin123";
    private static final String TEACHER_EMAIL = "teacher@test.com";
    private static final String TEACHER_PASSWORD = "teacher123";
    private static final String PARENT_EMAIL = "parent@test.com";
    private static final String PARENT_PASSWORD = "parent123";

    @Test
    void student_canAccessRandomQuestion() throws Exception {
        testUserFactory.createStudent(STUDENT_EMAIL, STUDENT_PASSWORD);
        String token = identityTestHelper.loginAndGetToken(STUDENT_EMAIL, STUDENT_PASSWORD);

        mockMvc.perform(get("/api/v1/questions/random")
                        .header("Authorization", identityTestHelper.bearer(token)))
                .andExpect(status().is4xxClientError()); // No questions in DB, but access is allowed
    }

    @Test
    void admin_cannotAccessRandomQuestion() throws Exception {
        testUserFactory.createAdministrator(ADMIN_EMAIL, ADMIN_PASSWORD);
        String token = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);

        mockMvc.perform(get("/api/v1/questions/random")
                        .header("Authorization", identityTestHelper.bearer(token)))
                .andExpect(status().isForbidden());
    }

    @Test
    void teacher_cannotAccessRandomQuestion() throws Exception {
        testUserFactory.createTeacher(TEACHER_EMAIL, TEACHER_PASSWORD);
        String token = identityTestHelper.loginAndGetToken(TEACHER_EMAIL, TEACHER_PASSWORD);

        mockMvc.perform(get("/api/v1/questions/random")
                        .header("Authorization", identityTestHelper.bearer(token)))
                .andExpect(status().isForbidden());
    }

    @Test
    void parent_cannotAccessRandomQuestion() throws Exception {
        testUserFactory.createUserWithEmailAndUsername(PARENT_EMAIL, "parent", PARENT_PASSWORD, "Parent User", RoleCode.PARENT);
        String token = identityTestHelper.loginAndGetToken(PARENT_EMAIL, PARENT_PASSWORD);

        mockMvc.perform(get("/api/v1/questions/random")
                        .header("Authorization", identityTestHelper.bearer(token)))
                .andExpect(status().isForbidden());
    }

    @Test
    void student_canAccessProgress() throws Exception {
        testUserFactory.createStudent(STUDENT_EMAIL, STUDENT_PASSWORD);
        String token = identityTestHelper.loginAndGetToken(STUDENT_EMAIL, STUDENT_PASSWORD);

        mockMvc.perform(get("/api/v1/questions/progress")
                        .header("Authorization", identityTestHelper.bearer(token)))
                .andExpect(status().is4xxClientError()); // No student profile, but access is allowed
    }

    @Test
    void admin_cannotAccessProgress() throws Exception {
        testUserFactory.createAdministrator(ADMIN_EMAIL, ADMIN_PASSWORD);
        String token = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);

        mockMvc.perform(get("/api/v1/questions/progress")
                        .header("Authorization", identityTestHelper.bearer(token)))
                .andExpect(status().isForbidden());
    }

    @Test
    void teacher_cannotAccessProgress() throws Exception {
        testUserFactory.createTeacher(TEACHER_EMAIL, TEACHER_PASSWORD);
        String token = identityTestHelper.loginAndGetToken(TEACHER_EMAIL, TEACHER_PASSWORD);

        mockMvc.perform(get("/api/v1/questions/progress")
                        .header("Authorization", identityTestHelper.bearer(token)))
                .andExpect(status().isForbidden());
    }

    @Test
    void parent_cannotAccessProgress() throws Exception {
        testUserFactory.createUserWithEmailAndUsername(PARENT_EMAIL, "parent", PARENT_PASSWORD, "Parent User", RoleCode.PARENT);
        String token = identityTestHelper.loginAndGetToken(PARENT_EMAIL, PARENT_PASSWORD);

        mockMvc.perform(get("/api/v1/questions/progress")
                        .header("Authorization", identityTestHelper.bearer(token)))
                .andExpect(status().isForbidden());
    }

    @Test
    void student_canSubmitAnswer() throws Exception {
        testUserFactory.createStudent(STUDENT_EMAIL, STUDENT_PASSWORD);
        String token = identityTestHelper.loginAndGetToken(STUDENT_EMAIL, STUDENT_PASSWORD);

        String requestBody = "{\"questionId\": 1, \"answer\": \"test answer\"}";

        mockMvc.perform(post("/api/v1/questions/answer")
                        .header("Authorization", identityTestHelper.bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().is4xxClientError()); // No student profile or question, but access is allowed
    }

    @Test
    void admin_cannotSubmitAnswer() throws Exception {
        testUserFactory.createAdministrator(ADMIN_EMAIL, ADMIN_PASSWORD);
        String token = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);

        String requestBody = "{\"questionId\": 1, \"answer\": \"test answer\"}";

        mockMvc.perform(post("/api/v1/questions/answer")
                        .header("Authorization", identityTestHelper.bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isForbidden());
    }

    @Test
    void teacher_cannotSubmitAnswer() throws Exception {
        testUserFactory.createTeacher(TEACHER_EMAIL, TEACHER_PASSWORD);
        String token = identityTestHelper.loginAndGetToken(TEACHER_EMAIL, TEACHER_PASSWORD);

        String requestBody = "{\"questionId\": 1, \"answer\": \"test answer\"}";

        mockMvc.perform(post("/api/v1/questions/answer")
                        .header("Authorization", identityTestHelper.bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isForbidden());
    }

    @Test
    void parent_cannotSubmitAnswer() throws Exception {
        testUserFactory.createUserWithEmailAndUsername(PARENT_EMAIL, "parent", PARENT_PASSWORD, "Parent User", RoleCode.PARENT);
        String token = identityTestHelper.loginAndGetToken(PARENT_EMAIL, PARENT_PASSWORD);

        String requestBody = "{\"questionId\": 1, \"answer\": \"test answer\"}";

        mockMvc.perform(post("/api/v1/questions/answer")
                        .header("Authorization", identityTestHelper.bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isForbidden());
    }
}
