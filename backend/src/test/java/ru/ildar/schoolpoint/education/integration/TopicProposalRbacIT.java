package ru.ildar.schoolpoint.education.integration;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.TopicProposalRepository;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * RBAC regression tests for Topic Proposal workflow.
 *
 * <p>Verifies that:
 * <ul>
 *   <li>CONTENT_MANAGER has TOPIC_PROPOSAL_CREATE, VIEW_OWN, CANCEL</li>
 *   <li>CONTENT_MANAGER does NOT have TOPIC_PROPOSAL_APPROVE, REJECT, VIEW_ALL</li>
 *   <li>ADMINISTRATOR has TOPIC_PROPOSAL_APPROVE, REJECT, VIEW_ALL, but not CREATE</li>
 *   <li>CM can create proposal but cannot approve/reject</li>
 *   <li>Admin can approve/reject but cannot create proposal</li>
 * </ul>
 */
class TopicProposalRbacIT extends AbstractPostgresIntegrationTest {

    private static final String CM_EMAIL = "cm-proposal-rbac@test.local";
    private static final String CM_PASSWORD = "Test123!";
    private static final String ADMIN_EMAIL = "admin-proposal-rbac@test.local";
    private static final String ADMIN_PASSWORD = "Test123!";

    @Autowired
    private RolePermissionRepository rolePermissionRepository;

    @Autowired
    private TopicProposalRepository topicProposalRepository;

    private String cmToken;
    private String adminToken;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createUserWithEmailAndUsername(
                CM_EMAIL, "cm-proposal-rbac", CM_PASSWORD, "CM Proposal RBAC", RoleCode.CONTENT_MANAGER);
        testUserFactory.createUserWithEmailAndUsername(
                ADMIN_EMAIL, "admin-proposal-rbac", ADMIN_PASSWORD, "Admin Proposal RBAC", RoleCode.ADMINISTRATOR);

        cmToken = identityTestHelper.loginAndGetToken("cm-proposal-rbac", CM_PASSWORD);
        adminToken = identityTestHelper.loginAndGetToken("admin-proposal-rbac", ADMIN_PASSWORD);
    }

    @Nested
    @DisplayName("Role-Permission Seed Verification")
    class PermissionSeed {

        @Test
        @DisplayName("CM has required TOPIC_PROPOSAL_* permissions in DB")
        void contentManagerHasTopicProposalPermissions() {
            Set<String> assigned = rolePermissionRepository
                    .findPermissionCodesByRoleCode(RoleCode.CONTENT_MANAGER);

            assertTrue(assigned.contains("TOPIC_PROPOSAL_CREATE"),
                    "CM must have TOPIC_PROPOSAL_CREATE");
            assertTrue(assigned.contains("TOPIC_PROPOSAL_VIEW_OWN"),
                    "CM must have TOPIC_PROPOSAL_VIEW_OWN");
            assertTrue(assigned.contains("TOPIC_PROPOSAL_CANCEL"),
                    "CM must have TOPIC_PROPOSAL_CANCEL");
        }

        @Test
        @DisplayName("CM does NOT have approve/reject/view_all permissions")
        void contentManagerLacksReviewPermissions() {
            Set<String> assigned = rolePermissionRepository
                    .findPermissionCodesByRoleCode(RoleCode.CONTENT_MANAGER);

            assertFalse(assigned.contains("TOPIC_PROPOSAL_APPROVE"),
                    "CM must NOT have TOPIC_PROPOSAL_APPROVE");
            assertFalse(assigned.contains("TOPIC_PROPOSAL_REJECT"),
                    "CM must NOT have TOPIC_PROPOSAL_REJECT");
            assertFalse(assigned.contains("TOPIC_PROPOSAL_VIEW_ALL"),
                    "CM must NOT have TOPIC_PROPOSAL_VIEW_ALL");
        }

        @Test
        @DisplayName("Admin has review permissions in DB")
        void administratorHasReviewPermissions() {
            Set<String> assigned = rolePermissionRepository
                    .findPermissionCodesByRoleCode(RoleCode.ADMINISTRATOR);

            assertTrue(assigned.contains("TOPIC_PROPOSAL_APPROVE"),
                    "ADMIN must have TOPIC_PROPOSAL_APPROVE");
            assertTrue(assigned.contains("TOPIC_PROPOSAL_REJECT"),
                    "ADMIN must have TOPIC_PROPOSAL_REJECT");
            assertTrue(assigned.contains("TOPIC_PROPOSAL_VIEW_ALL"),
                    "ADMIN must have TOPIC_PROPOSAL_VIEW_ALL");
        }
    }

    @Nested
    @DisplayName("Endpoint Access — CM")
    class ContentManagerEndpointAccess {

        @Test
        @DisplayName("CM can POST /topic-proposals (create)")
        void cmCanCreateProposal() throws Exception {
            // We need a valid PGS ID — use a dummy one; expect 404 (not 403)
            mockMvc.perform(post("/api/v1/topic-proposals")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + cmToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                        "programGradeSubjectId": 999999,
                                        "title": "RBAC Test Proposal",
                                        "reason": "Testing CM can create"
                                    }
                                    """))
                    .andExpect(status().isNotFound()); // 404 = valid auth, PGS not found
        }

        @Test
        @DisplayName("CM cannot POST /topic-proposals/{id}/approve (403)")
        void cmCannotApproveProposal() throws Exception {
            mockMvc.perform(post("/api/v1/topic-proposals/1/approve")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + cmToken))
                    .andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("CM cannot POST /topic-proposals/{id}/reject (403)")
        void cmCannotRejectProposal() throws Exception {
            mockMvc.perform(post("/api/v1/topic-proposals/1/reject")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + cmToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"reviewComment": "test rejection"}
                                    """))
                    .andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("CM cannot GET /topic-proposals (all) — needs VIEW_ALL (403)")
        void cmCannotListAllProposals() throws Exception {
            mockMvc.perform(get("/api/v1/topic-proposals")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + cmToken))
                    .andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("CM can GET /topic-proposals/my (VIEW_OWN)")
        void cmCanListOwnProposals() throws Exception {
            mockMvc.perform(get("/api/v1/topic-proposals/my")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + cmToken))
                    .andExpect(status().isOk());
        }
    }

    @Nested
    @DisplayName("Endpoint Access — Admin")
    class AdministratorEndpointAccess {

        @Test
        @DisplayName("Admin cannot POST /topic-proposals (no CREATE permission)")
        void adminCannotCreateProposal() throws Exception {
            mockMvc.perform(post("/api/v1/topic-proposals")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                        "programGradeSubjectId": 999999,
                                        "title": "Admin should not create",
                                        "reason": "Testing admin cannot create"
                                    }
                                    """))
                    .andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("Admin can GET /topic-proposals (VIEW_ALL)")
        void adminCanListAllProposals() throws Exception {
            mockMvc.perform(get("/api/v1/topic-proposals")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                    .andExpect(status().isOk());
        }

        @Test
        @DisplayName("Admin cannot POST /topic-proposals/{id}/approve with nonexistent id (404, not 403)")
        void adminCanApproveEndpoint() throws Exception {
            mockMvc.perform(post("/api/v1/topic-proposals/999999/approve")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                    .andExpect(status().isNotFound()); // 404 = valid auth, proposal not found
        }

        @Test
        @DisplayName("Admin can POST /topic-proposals/{id}/reject endpoint (404 for nonexistent, not 403)")
        void adminCanRejectEndpoint() throws Exception {
            mockMvc.perform(post("/api/v1/topic-proposals/999999/reject")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"reviewComment": "Not suitable for curriculum"}
                                    """))
                    .andExpect(status().isNotFound()); // 404 = valid auth, proposal not found
        }
    }
}
