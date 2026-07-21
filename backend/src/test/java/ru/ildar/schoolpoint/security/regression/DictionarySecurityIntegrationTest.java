package ru.ildar.schoolpoint.security.regression;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.subjects.dto.CreateSubjectRequest;
import ru.ildar.schoolpoint.subjects.dto.UpdateSubjectRequest;
import ru.ildar.schoolpoint.dictionary.gradescale.dto.CreateGradeScaleRequest;
import ru.ildar.schoolpoint.dictionary.gradescale.dto.UpdateGradeScaleRequest;
import ru.ildar.schoolpoint.dictionary.gradevalue.dto.CreateGradeValueRequest;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

public class DictionarySecurityIntegrationTest extends BaseIntegrationTest {

    @Autowired
    private ObjectMapper objectMapper;

    private UserEntity student;
    private UserEntity teacher;
    private UserEntity parent;
    private UserEntity admin;
    private String studentToken;
    private String teacherToken;
    private String parentToken;
    private String adminToken;

    @BeforeEach
    public void setUp() throws Exception {
        student = testUserFactory.createStudent("student@test.com", "password123");
        teacher = testUserFactory.createTeacher("teacher@test.com", "password123");
        parent = testUserFactory.createUserWithEmailAndUsername("parent@test.com", "parent", "password123", "Parent", RoleCode.PARENT);
        admin = testUserFactory.createAdministrator("admin@test.com", "password123");

        studentToken = identityTestHelper.loginAndGetToken("student@test.com", "password123");
        teacherToken = identityTestHelper.loginAndGetToken("teacher@test.com", "password123");
        parentToken = identityTestHelper.loginAndGetToken("parent@test.com", "password123");
        adminToken = identityTestHelper.loginAndGetToken("admin@test.com", "password123");
    }

    // === Subject Controller Tests ===

    @Test
    public void studentCannotCreateSubject() throws Exception {
        CreateSubjectRequest request = new CreateSubjectRequest("Mathematics", 1L, null, 1);

        mockMvc.perform(post("/api/v1/subjects")
                .header("Authorization", identityTestHelper.bearer(studentToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden());
    }

    @Test
    public void studentCannotUpdateSubject() throws Exception {
        // First create a subject as admin
        CreateSubjectRequest createRequest = new CreateSubjectRequest("Physics", 1L, null, 1);
        MvcResult result = mockMvc.perform(post("/api/v1/subjects")
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(createRequest)))
                .andExpect(status().isCreated())
                .andReturn();

        String response = result.getResponse().getContentAsString();
        Long subjectId = objectMapper.readTree(response).get("id").asLong();

        // Try to update as student
        UpdateSubjectRequest updateRequest = new UpdateSubjectRequest("Physics Updated", 1L, null, 1, true);
        mockMvc.perform(put("/api/v1/subjects/" + subjectId)
                .header("Authorization", identityTestHelper.bearer(studentToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(updateRequest)))
                .andExpect(status().isForbidden());
    }

    @Test
    public void studentCannotDeleteSubject() throws Exception {
        // First create a subject as admin
        CreateSubjectRequest request = new CreateSubjectRequest("Chemistry", 1L, null, 1);
        MvcResult result = mockMvc.perform(post("/api/v1/subjects")
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andReturn();

        String response = result.getResponse().getContentAsString();
        Long subjectId = objectMapper.readTree(response).get("id").asLong();

        // Try to delete as student
        mockMvc.perform(delete("/api/v1/subjects/" + subjectId)
                .header("Authorization", identityTestHelper.bearer(studentToken)))
                .andExpect(status().isForbidden());
    }

    @Test
    public void teacherCannotCreateSubject() throws Exception {
        CreateSubjectRequest request = new CreateSubjectRequest("Biology", 1L, null, 1);

        mockMvc.perform(post("/api/v1/subjects")
                .header("Authorization", identityTestHelper.bearer(teacherToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden());
    }

    @Test
    public void teacherCannotUpdateSubject() throws Exception {
        CreateSubjectRequest createRequest = new CreateSubjectRequest("History", 1L, null, 1);
        MvcResult result = mockMvc.perform(post("/api/v1/subjects")
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(createRequest)))
                .andExpect(status().isCreated())
                .andReturn();

        String response = result.getResponse().getContentAsString();
        Long subjectId = objectMapper.readTree(response).get("id").asLong();

        UpdateSubjectRequest updateRequest = new UpdateSubjectRequest("History Updated", 1L, null, 1, true);
        mockMvc.perform(put("/api/v1/subjects/" + subjectId)
                .header("Authorization", identityTestHelper.bearer(teacherToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(updateRequest)))
                .andExpect(status().isForbidden());
    }

    @Test
    public void parentCannotDeleteSubject() throws Exception {
        CreateSubjectRequest request = new CreateSubjectRequest("Geography", 1L, null, 1);
        MvcResult result = mockMvc.perform(post("/api/v1/subjects")
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andReturn();

        String response = result.getResponse().getContentAsString();
        Long subjectId = objectMapper.readTree(response).get("id").asLong();

        mockMvc.perform(delete("/api/v1/subjects/" + subjectId)
                .header("Authorization", identityTestHelper.bearer(parentToken)))
                .andExpect(status().isForbidden());
    }

    @Test
    public void adminCanModifySubjects() throws Exception {
        CreateSubjectRequest createRequest = new CreateSubjectRequest("Art", 1L, null, 1);
        MvcResult result = mockMvc.perform(post("/api/v1/subjects")
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(createRequest)))
                .andExpect(status().isCreated())
                .andReturn();

        String response = result.getResponse().getContentAsString();
        Long subjectId = objectMapper.readTree(response).get("id").asLong();

        UpdateSubjectRequest updateRequest = new UpdateSubjectRequest("Art Updated", 1L, null, 1, true);
        mockMvc.perform(put("/api/v1/subjects/" + subjectId)
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(updateRequest)))
                .andExpect(status().isOk());

        mockMvc.perform(delete("/api/v1/subjects/" + subjectId)
                .header("Authorization", identityTestHelper.bearer(adminToken)))
                .andExpect(status().isNoContent());
    }

    // === SubjectType Controller Tests ===

    @Test
    public void studentCannotCreateSubjectType() throws Exception {
        mockMvc.perform(post("/api/v1/subject-types")
                .header("Authorization", identityTestHelper.bearer(studentToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Core\",\"sortOrder\":1}"))
                .andExpect(status().isForbidden());
    }

    @Test
    public void teacherCannotUpdateSubjectType() throws Exception {
        // Create as admin
        MvcResult result = mockMvc.perform(post("/api/v1/subject-types")
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Elective\",\"sortOrder\":2}"))
                .andExpect(status().isCreated())
                .andReturn();

        String response = result.getResponse().getContentAsString();
        Long typeId = objectMapper.readTree(response).get("id").asLong();

        // Try to update as teacher
        mockMvc.perform(put("/api/v1/subject-types/" + typeId)
                .header("Authorization", identityTestHelper.bearer(teacherToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Elective Updated\",\"sortOrder\":2}"))
                .andExpect(status().isForbidden());
    }

    @Test
    public void parentCannotDeleteSubjectType() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/subject-types")
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Special\",\"sortOrder\":3}"))
                .andExpect(status().isCreated())
                .andReturn();

        String response = result.getResponse().getContentAsString();
        Long typeId = objectMapper.readTree(response).get("id").asLong();

        mockMvc.perform(delete("/api/v1/subject-types/" + typeId)
                .header("Authorization", identityTestHelper.bearer(parentToken)))
                .andExpect(status().isForbidden());
    }

    // === GradeScale Controller Tests ===

    @Test
    public void teacherCannotModifyGradeScale() throws Exception {
        CreateGradeScaleRequest createRequest = new CreateGradeScaleRequest("10PT", "10-point scale", 1, 10, true);
        MvcResult result = mockMvc.perform(post("/api/v1/grade-scales")
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(createRequest)))
                .andExpect(status().isCreated())
                .andReturn();

        String response = result.getResponse().getContentAsString();
        Long scaleId = objectMapper.readTree(response).get("id").asLong();

        // Try to update as teacher
        UpdateGradeScaleRequest updateRequest = new UpdateGradeScaleRequest("10PT", "10-point scale updated", 1, 10, true);
        mockMvc.perform(put("/api/v1/grade-scales/" + scaleId)
                .header("Authorization", identityTestHelper.bearer(teacherToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(updateRequest)))
                .andExpect(status().isForbidden());
    }

    @Test
    public void studentCannotCreateGradeScale() throws Exception {
        CreateGradeScaleRequest request = new CreateGradeScaleRequest("STD", "Student scale", 1, 5, true);

        mockMvc.perform(post("/api/v1/grade-scales")
                .header("Authorization", identityTestHelper.bearer(studentToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden());
    }

    @Test
    public void parentCannotPatchGradeScale() throws Exception {
        CreateGradeScaleRequest createRequest = new CreateGradeScaleRequest("PRN", "Parent scale", 1, 5, true);
        MvcResult result = mockMvc.perform(post("/api/v1/grade-scales")
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(createRequest)))
                .andExpect(status().isCreated())
                .andReturn();

        String response = result.getResponse().getContentAsString();
        Long scaleId = objectMapper.readTree(response).get("id").asLong();

        mockMvc.perform(patch("/api/v1/grade-scales/" + scaleId)
                .header("Authorization", identityTestHelper.bearer(parentToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"active\":false}"))
                .andExpect(status().isForbidden());
    }

    // === GradeValue Controller Tests ===

    @Test
    public void parentCannotModifyGradeValue() throws Exception {
        // First create a scale as admin
        CreateGradeScaleRequest scaleRequest = new CreateGradeScaleRequest("TST", "Test scale", 1, 10, true);
        MvcResult scaleResult = mockMvc.perform(post("/api/v1/grade-scales")
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(scaleRequest)))
                .andExpect(status().isCreated())
                .andReturn();

        String scaleResponse = scaleResult.getResponse().getContentAsString();
        Long scaleId = objectMapper.readTree(scaleResponse).get("id").asLong();

        // Try to create grade value as parent
        CreateGradeValueRequest valueRequest = new CreateGradeValueRequest(10, "Excellent", "EX", 1, true);
        mockMvc.perform(post("/api/v1/grade-values/scales/" + scaleId)
                .header("Authorization", identityTestHelper.bearer(parentToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(valueRequest)))
                .andExpect(status().isForbidden());
    }

    @Test
    public void studentCannotCreateGradeValue() throws Exception {
        CreateGradeScaleRequest scaleRequest = new CreateGradeScaleRequest("STDTST", "Student test scale", 1, 5, true);
        MvcResult scaleResult = mockMvc.perform(post("/api/v1/grade-scales")
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(scaleRequest)))
                .andExpect(status().isCreated())
                .andReturn();

        String scaleResponse = scaleResult.getResponse().getContentAsString();
        Long scaleId = objectMapper.readTree(scaleResponse).get("id").asLong();

        CreateGradeValueRequest valueRequest = new CreateGradeValueRequest(5, "Good", "GD", 1, true);
        mockMvc.perform(post("/api/v1/grade-values/scales/" + scaleId)
                .header("Authorization", identityTestHelper.bearer(studentToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(valueRequest)))
                .andExpect(status().isForbidden());
    }

    @Test
    public void teacherCannotCreateGradeValue() throws Exception {
        CreateGradeScaleRequest scaleRequest = new CreateGradeScaleRequest("TCHTST", "Teacher test scale", 1, 10, true);
        MvcResult scaleResult = mockMvc.perform(post("/api/v1/grade-scales")
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(scaleRequest)))
                .andExpect(status().isCreated())
                .andReturn();

        String scaleResponse = scaleResult.getResponse().getContentAsString();
        Long scaleId = objectMapper.readTree(scaleResponse).get("id").asLong();

        CreateGradeValueRequest valueRequest = new CreateGradeValueRequest(8, "Very Good", "VG", 1, true);
        mockMvc.perform(post("/api/v1/grade-values/scales/" + scaleId)
                .header("Authorization", identityTestHelper.bearer(teacherToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(valueRequest)))
                .andExpect(status().isForbidden());
    }

    @Test
    public void adminCanModifyGradeValue() throws Exception {
        CreateGradeScaleRequest scaleRequest = new CreateGradeScaleRequest("ADMTST", "Admin test scale", 1, 10, true);
        MvcResult scaleResult = mockMvc.perform(post("/api/v1/grade-scales")
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(scaleRequest)))
                .andExpect(status().isCreated())
                .andReturn();

        String scaleResponse = scaleResult.getResponse().getContentAsString();
        Long scaleId = objectMapper.readTree(scaleResponse).get("id").asLong();

        CreateGradeValueRequest valueRequest = new CreateGradeValueRequest(10, "Perfect", "PF", 1, true);
        mockMvc.perform(post("/api/v1/grade-values/scales/" + scaleId)
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(valueRequest)))
                .andExpect(status().isCreated());
    }
}
