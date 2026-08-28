package ru.ildar.schoolpoint.assessment;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;
import ru.ildar.schoolpoint.assessment.domain.*;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class QuizControllerIntegrationTest extends BaseIntegrationTest {

    private static int counter = 0;

    private String sysAdminToken;
    private String teacherToken;
    private String studentToken;

    @Autowired
    private QuizRepository quizRepository;

    @BeforeEach
    void setUp() throws Exception {
        counter++;
        String sysAdminEmail = "sysadm_qz" + counter + "@test.com";
        String teacherEmail = "teacher_qz" + counter + "@test.com";
        String studentEmail = "student_qz" + counter + "@test.com";

        testUserFactory.createSystemAdmin(sysAdminEmail, "admin123");
        testUserFactory.createTeacher(teacherEmail, "teacher123");
        testUserFactory.createStudent(studentEmail, "student123");

        sysAdminToken = identityTestHelper.loginAndGetToken(sysAdminEmail, "admin123");
        teacherToken = identityTestHelper.loginAndGetToken(teacherEmail, "teacher123");
        studentToken = identityTestHelper.loginAndGetToken(studentEmail, "student123");
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }

    // ====================== List Quizzes ======================

    @Test
    void listQuizzes_WithQuizView_Returns200() throws Exception {
        createQuiz("First Quiz", QuizStatus.PUBLISHED, 1L);

        mockMvc.perform(get("/api/v1/quizzes")
                        .header("Authorization", bearer(sysAdminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].title").value("First Quiz"))
                .andExpect(jsonPath("$.content[0].status").value("PUBLISHED"));
    }

    @Test
    void listQuizzes_WithoutQuizView_Returns403() throws Exception {
        mockMvc.perform(get("/api/v1/quizzes")
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isForbidden());
    }

    @Test
    void listQuizzes_NoAuth_Returns401() throws Exception {
        mockMvc.perform(get("/api/v1/quizzes"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void listQuizzes_DeletedQuiz_NotReturned() throws Exception {
        UUID quizId = createQuiz("Visible Quiz", QuizStatus.PUBLISHED, 1L);
        createQuiz("Deleted Quiz", QuizStatus.PUBLISHED, 1L);

        QuizEntity deleted = quizRepository.findById(quizId).orElseThrow();
        deleted.markDeleted(1L);
        quizRepository.save(deleted);

        mockMvc.perform(get("/api/v1/quizzes")
                        .header("Authorization", bearer(sysAdminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].title").value("Deleted Quiz"));
    }

    @Test
    void listQuizzes_FilterByStatus() throws Exception {
        createQuiz("Draft Quiz", QuizStatus.DRAFT, 1L);
        createQuiz("Published Quiz", QuizStatus.PUBLISHED, 1L);

        mockMvc.perform(get("/api/v1/quizzes")
                        .param("status", "PUBLISHED")
                        .header("Authorization", bearer(sysAdminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].title").value("Published Quiz"));

        mockMvc.perform(get("/api/v1/quizzes")
                        .param("status", "DRAFT")
                        .header("Authorization", bearer(sysAdminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].title").value("Draft Quiz"));
    }

    @Test
    void listQuizzes_SearchByTitle() throws Exception {
        createQuiz("Math Quiz", QuizStatus.PUBLISHED, 1L);
        createQuiz("Science Quiz", QuizStatus.PUBLISHED, 1L);
        createQuiz("History Exam", QuizStatus.PUBLISHED, 1L);

        mockMvc.perform(get("/api/v1/quizzes")
                        .param("search", "Math")
                        .header("Authorization", bearer(sysAdminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].title").value("Math Quiz"));

        mockMvc.perform(get("/api/v1/quizzes")
                        .param("search", "quiz")
                        .header("Authorization", bearer(sysAdminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2));
    }

    @Test
    void listQuizzes_Pagination() throws Exception {
        for (int i = 1; i <= 5; i++) {
            createQuiz("Quiz " + i, QuizStatus.PUBLISHED, 1L);
        }

        mockMvc.perform(get("/api/v1/quizzes")
                        .param("size", "2")
                        .param("page", "0")
                        .header("Authorization", bearer(sysAdminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2))
                .andExpect(jsonPath("$.totalElements").value(5))
                .andExpect(jsonPath("$.totalPages").value(3));

        mockMvc.perform(get("/api/v1/quizzes")
                        .param("size", "2")
                        .param("page", "2")
                        .header("Authorization", bearer(sysAdminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1));
    }

    @Test
    void listQuizzes_EmptyResult() throws Exception {
        mockMvc.perform(get("/api/v1/quizzes")
                        .header("Authorization", bearer(sysAdminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(0))
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void listQuizzes_DtoDoesNotExposeInternalFields() throws Exception {
        createQuiz("Test Quiz", QuizStatus.PUBLISHED, 1L);

        ResultActions result = mockMvc.perform(get("/api/v1/quizzes")
                        .header("Authorization", bearer(sysAdminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").isNotEmpty())
                .andExpect(jsonPath("$.content[0].title").value("Test Quiz"))
                .andExpect(jsonPath("$.content[0].quizType").value("HOMEWORK"))
                .andExpect(jsonPath("$.content[0].status").value("PUBLISHED"))
                .andExpect(jsonPath("$.content[0].questionCount").value(0))
                .andExpect(jsonPath("$.content[0].createdBy").exists())
                .andExpect(jsonPath("$.content[0].createdAt").exists())
                .andExpect(jsonPath("$.content[0].updatedAt").exists());

        String response = result.andReturn().getResponse().getContentAsString();
        assertFalse(response.contains("description"), "DTO should not expose description");
        assertFalse(response.contains("timeLimitMinutes"), "DTO should not expose timeLimitMinutes");
        assertFalse(response.contains("passingScorePercent"), "DTO should not expose passingScorePercent");
    }

    @Test
    void listQuizzes_InvalidStatus_Returns400() throws Exception {
        mockMvc.perform(get("/api/v1/quizzes")
                        .param("status", "INVALID_STATUS")
                        .header("Authorization", bearer(sysAdminToken)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void listQuizzes_TeacherWithoutQuizView_Returns403() throws Exception {
        createQuiz("Teacher Quiz", QuizStatus.PUBLISHED, 2L);

        mockMvc.perform(get("/api/v1/quizzes")
                        .header("Authorization", bearer(teacherToken)))
                .andExpect(status().isForbidden());
    }

    // ====================== Helpers ======================

    private UUID createQuiz(String title, QuizStatus status, Long createdBy) {
        QuizEntity quiz = new QuizEntity(createdBy);
        quiz.addNewVersion(title, "Description", QuizType.HOMEWORK, status,
                null, null, false, false, null, createdBy);
        return quizRepository.save(quiz).getId();
    }
}
