package ru.ildar.schoolpoint.approval;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import ru.ildar.schoolpoint.approval.enums.ApprovalHistoryEvent;
import ru.ildar.schoolpoint.approval.enums.ApprovalStatus;
import ru.ildar.schoolpoint.approval.repository.ApprovalHistoryRepository;
import ru.ildar.schoolpoint.approval.repository.ApprovalRequestRepository;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import org.springframework.test.context.TestPropertySource;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@TestPropertySource(properties = {
    "spring.datasource.url=jdbc:h2:mem:testdb;MODE=PostgreSQL;NON_KEYWORDS=VALUE",
    "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
    "app.mail.from-email=test@schoolpoint.local",
    "app.mail.from-name=Test",
    "spring.mail.host=localhost",
    "spring.mail.port=1025",
    "spring.mail.username=test",
    "spring.mail.password=test",
    "spring.mail.properties.mail.smtp.auth=false",
    "app.admin.password=test123"
})
class ProgramApprovalFlowIntegrationTest extends BaseIntegrationTest {

    private static final String ADMIN_EMAIL = "sysadmin@test.com";
    private static final String STUDENT_EMAIL = "student@test.com";
    private static final String PASSWORD = "Test123!";

    @Autowired
    private EducationSystemRepository educationSystemRepository;

    @Autowired
    private EducationProgramRepository programRepository;

    @Autowired
    private ApprovalRequestRepository approvalRequestRepository;

    @Autowired
    private ApprovalHistoryRepository approvalHistoryRepository;

    private String adminToken;
    private String studentToken;
    private Long educationSystemId;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createUserWithEmailAndUsername(
                ADMIN_EMAIL, "sysadmin", PASSWORD, "System Admin", RoleCode.SYSTEM_ADMIN);
        testUserFactory.createUserWithEmailAndUsername(
                STUDENT_EMAIL, "student", PASSWORD, "Student", RoleCode.STUDENT);

        adminToken = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, PASSWORD);
        studentToken = identityTestHelper.loginAndGetToken(STUDENT_EMAIL, PASSWORD);

        EducationSystemEntity eduSystem = educationSystemRepository.save(
                new EducationSystemEntity("TEST", "Test System", "Test education system", 1L));
        educationSystemId = eduSystem.getId();
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }

    private ResultActions performCreate(String token, String payload) throws Exception {
        String requestJson = objectMapper.writeValueAsString(Map.of(
                "resourceType", "education.program",
                "operation", "CREATE",
                "title", "Create Program: Algebra",
                "description", "New algebra program",
                "payload", payload
        ));
        return mockMvc.perform(post("/api/v1/approval-requests")
                .header("Authorization", bearer(token))
                .contentType(MediaType.APPLICATION_JSON)
                .content(requestJson));
    }

    private ResultActions performTransition(String token, Long requestId, String action, String comment) throws Exception {
        Map<String, Object> body = comment != null
                ? Map.of("action", action, "comment", comment)
                : Map.of("action", action);
        return mockMvc.perform(post("/api/v1/approval-requests/{id}/transitions", requestId)
                .header("Authorization", bearer(token))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)));
    }

    private String programPayload() throws Exception {
        return objectMapper.writeValueAsString(Map.of(
                "title", "Algebra",
                "description", "Basic algebra course",
                "goals", "Learn algebraic concepts",
                "educationSystemId", educationSystemId
        ));
    }

    @Test
    void fullProgramCreateApprovalFlow() throws Exception {
        String payload = programPayload();

        Long requestId = createApprovalRequest(adminToken, payload);
        assertEquals("DRAFT", getStatus(requestId));

        submitRequest(adminToken, requestId);
        assertEquals("NEW", getStatus(requestId));

        startReview(adminToken, requestId);
        assertEquals("IN_REVIEW", getStatus(requestId));

        approveRequest(adminToken, requestId);
        assertEquals("IMPLEMENTED", getStatus(requestId));

        assertTrue(programRepository.findByEducationSystemIdAndIsDeletedFalse(educationSystemId, null)
                .stream().anyMatch(p -> "Algebra".equals(p.getTitle())));
    }

    @Test
    void rejectFlow() throws Exception {
        String payload = programPayload();
        Long requestId = createApprovalRequest(adminToken, payload);
        submitRequest(adminToken, requestId);
        startReview(adminToken, requestId);

        performTransition(adminToken, requestId, "REJECT", "Does not meet requirements")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"));

        assertEquals(ApprovalStatus.REJECTED, getRequestStatus(requestId));
    }

    @Test
    void cancelDraft() throws Exception {
        String payload = programPayload();
        Long requestId = createApprovalRequest(adminToken, payload);

        mockMvc.perform(post("/api/v1/approval-requests/{id}/cancel", requestId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isNoContent());

        assertEquals(ApprovalStatus.CANCELLED, getRequestStatus(requestId));
    }

    @Test
    void cannotApproveFromDraft() throws Exception {
        String payload = programPayload();
        Long requestId = createApprovalRequest(adminToken, payload);

        performTransition(adminToken, requestId, "APPROVE", null)
                .andExpect(status().isBadRequest());
    }

    @Test
    void studentCannotCreateApprovalRequest() throws Exception {
        String payload = programPayload();
        performCreate(studentToken, payload)
                .andExpect(status().isForbidden());
    }

    @Test
    void historyIsRecorded() throws Exception {
        String payload = programPayload();
        Long requestId = createApprovalRequest(adminToken, payload);
        submitRequest(adminToken, requestId);

        var history = mockMvc.perform(get("/api/v1/approval-requests/{id}/history", requestId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].event").value(ApprovalHistoryEvent.REQUEST_CREATED.name()))
                .andExpect(jsonPath("$[1].event").value(ApprovalHistoryEvent.SUBMITTED.name()))
                .andReturn();
    }

    @Test
    void addComment() throws Exception {
        String payload = programPayload();
        Long requestId = createApprovalRequest(adminToken, payload);

        String commentJson = objectMapper.writeValueAsString(Map.of("comment", "Please review this request"));
        mockMvc.perform(post("/api/v1/approval-requests/{id}/comments", requestId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(commentJson))
                .andExpect(status().isCreated());

        var history = mockMvc.perform(get("/api/v1/approval-requests/{id}/history", requestId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[1].event").value(ApprovalHistoryEvent.COMMENT_ADDED.name()))
                .andExpect(jsonPath("$[1].comment").value("Please review this request"))
                .andReturn();
    }

    @Test
    void invalidResourceType() throws Exception {
        String requestJson = objectMapper.writeValueAsString(Map.of(
                "resourceType", "invalid.unknown",
                "operation", "CREATE",
                "title", "Test",
                "payload", "{}"
        ));
        mockMvc.perform(post("/api/v1/approval-requests")
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestJson))
                .andExpect(status().isBadRequest());
    }

    @Test
    void missingTitleValidation() throws Exception {
        String payload = objectMapper.writeValueAsString(Map.of(
                "title", "",
                "educationSystemId", educationSystemId
        ));
        String requestJson = objectMapper.writeValueAsString(Map.of(
                "resourceType", "education.program",
                "operation", "CREATE",
                "title", "Create Program",
                "payload", payload
        ));
        mockMvc.perform(post("/api/v1/approval-requests")
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestJson))
                .andExpect(status().isBadRequest());
    }

    // ---- helper methods ----

    private Long createApprovalRequest(String token, String payload) throws Exception {
        var result = performCreate(token, payload)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    private void submitRequest(String token, Long requestId) throws Exception {
        performTransition(token, requestId, "SUBMIT", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("NEW"));
    }

    private void startReview(String token, Long requestId) throws Exception {
        performTransition(token, requestId, "START_REVIEW", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_REVIEW"));
    }

    private void approveRequest(String token, Long requestId) throws Exception {
        performTransition(token, requestId, "APPROVE", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IMPLEMENTED"));
    }

    private String getStatus(Long requestId) throws Exception {
        var result = mockMvc.perform(get("/api/v1/approval-requests/{id}", requestId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("status").asText();
    }

    private ApprovalStatus getRequestStatus(Long requestId) {
        return approvalRequestRepository.findByIdAndIsDeletedFalse(requestId)
                .orElseThrow().getStatus();
    }
}
