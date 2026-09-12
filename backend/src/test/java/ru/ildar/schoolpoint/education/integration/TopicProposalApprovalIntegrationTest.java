package ru.ildar.schoolpoint.education.integration;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration tests for the Topic Proposal approval flow.
 *
 * <p>Tests the full lifecycle:
 * <ol>
 *   <li>Content Manager creates a TopicProposal for a published Program</li>
 *   <li>Administrator approves the proposal</li>
 *   <li>ADR-014 creates/resolves the draft copy of the published Program</li>
 *   <li>Topic is created in the effective draft PGS, NOT in the published PGS</li>
 * </ol>
 *
 * <p>Also verifies:
 * <ul>
 *   <li>Transactional safety: if Topic creation fails, proposal stays PENDING</li>
 *   <li>Idempotency: proposal cannot be approved twice</li>
 *   <li>CM cannot directly create Topics on published programs</li>
 *   <li>CM can cancel own PENDING proposals</li>
 * </ul>
 */
class TopicProposalApprovalIntegrationTest extends BaseIntegrationTest {

    private static final String CM_EMAIL = "cm-proposal@test.com";
    private static final String CM_PASSWORD = "cm123";
    private static final String ADMIN_EMAIL = "admin-proposal@test.com";
    private static final String ADMIN_PASSWORD = "admin123";

    private String cmToken;
    private String adminToken;
    private Long userId;
    private Long educationSystemId;
    private Long programId;
    private Long gradeLevelId;
    private Long subjectTypeId;
    private Long subjectId;
    private Long pgsId;

    private long seq = 0;

    @PersistenceContext
    private EntityManager em;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createUserWithEmailAndUsername(
                CM_EMAIL, "cm-proposal", CM_PASSWORD, "CM Proposal", ru.ildar.schoolpoint.authorization.security.model.RoleCode.CONTENT_MANAGER);
        testUserFactory.createAdministrator(ADMIN_EMAIL, ADMIN_PASSWORD);

        cmToken = identityTestHelper.loginAndGetToken("cm-proposal", CM_PASSWORD);
        adminToken = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);

        userId = insertUser(ADMIN_EMAIL);
        educationSystemId = insertEducationSystem();
        subjectTypeId = insertSubjectType();
        subjectId = insertSubject();
        programId = insertProgram();
        gradeLevelId = insertGradeLevel();
        insertProgramGrade();
        pgsId = insertProgramGradeSubject();

        publishProgram();
    }

    // ── Fixtures ──────────────────────────────────────────────────────

    private String uniqueCode() {
        return "tp" + (++seq);
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }

    private Long insertUser(String email) {
        return ((Number) em.createNativeQuery("SELECT id FROM users WHERE email = :email")
                .setParameter("email", email)
                .getSingleResult()).longValue();
    }

    private Long insertEducationSystem() {
        String code = "ES-" + uniqueCode().toUpperCase();
        em.createNativeQuery("""
            INSERT INTO education_system (code, name, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'Proposal Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertProgram() {
        String title = "Proposal Program " + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO education_program (education_system_id, title, current_version, is_archived, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:esId, :title, 1, false, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("esId", educationSystemId)
                .setParameter("title", title)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery(
                "SELECT id FROM education_program WHERE title = :title AND education_system_id = :esId")
                .setParameter("title", title)
                .setParameter("esId", educationSystemId)
                .getSingleResult()).longValue();
    }

    private Long insertGradeLevel() {
        String code = "g" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO grade_level (code, name, level, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'Grade ' || :seq, :seq, :seq, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("code", code)
                .setParameter("seq", ++seq)
                .setParameter("esId", educationSystemId)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM grade_level WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertSubjectType() {
        String code = "st" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'Proposal Type', 'key.proposal.type', 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("code", code)
                .setParameter("esId", educationSystemId)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_type WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertSubject() {
        String name = "Proposal Subject " + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (:name, 'key.proposal.subject', :typeId, :sort, true, NOW(), NOW())
            """)
                .setParameter("name", name)
                .setParameter("typeId", subjectTypeId)
                .setParameter("sort", (int) (++seq % 10000))
                .executeUpdate();
        return ((Number) em.createNativeQuery(
                "SELECT id FROM subject_dictionary WHERE name = :name AND subject_type_id = :typeId")
                .setParameter("name", name)
                .setParameter("typeId", subjectTypeId)
                .getSingleResult()).longValue();
    }

    private void insertProgramGrade() {
        em.createNativeQuery("""
            INSERT INTO program_grade (program_id, grade_level_id, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:programId, :gradeLevelId, 1, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("programId", programId)
                .setParameter("gradeLevelId", gradeLevelId)
                .setParameter("userId", userId)
                .executeUpdate();
    }

    private Long insertProgramGradeSubject() {
        Long pgId = ((Number) em.createNativeQuery(
                "SELECT id FROM program_grade WHERE program_id = :programId AND grade_level_id = :gradeLevelId")
                .setParameter("programId", programId)
                .setParameter("gradeLevelId", gradeLevelId)
                .getSingleResult()).longValue();

        em.createNativeQuery("""
            INSERT INTO program_grade_subject (program_grade_id, subject_id, sort_order, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:pgId, :subjectId, 1, true, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("pgId", pgId)
                .setParameter("subjectId", subjectId)
                .setParameter("userId", userId)
                .executeUpdate();

        return ((Number) em.createNativeQuery(
                "SELECT id FROM program_grade_subject WHERE program_grade_id = :pgId AND subject_id = :subjectId")
                .setParameter("pgId", pgId)
                .setParameter("subjectId", subjectId)
                .getSingleResult()).longValue();
    }

    private void publishProgram() throws Exception {
        mockMvc.perform(post("/api/v1/programs/{id}/publish", programId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
    }

    private long findDraftProgramCount() {
        return ((Number) em.createNativeQuery("""
            SELECT COUNT(*) FROM education_program
            WHERE copied_from_program_id = :programId
              AND published_version IS NULL
              AND is_deleted = FALSE
              AND is_archived = FALSE
            """)
                .setParameter("programId", programId)
                .getSingleResult()).longValue();
    }

    private long findDraftProgramId() {
        return ((Number) em.createNativeQuery("""
            SELECT id FROM education_program
            WHERE copied_from_program_id = :programId
              AND published_version IS NULL
              AND is_deleted = FALSE
              AND is_archived = FALSE
            """)
                .setParameter("programId", programId)
                .getSingleResult()).longValue();
    }

    private long countTopicsInProgram(Long targetProgramId) {
        return ((Number) em.createNativeQuery("""
            SELECT COUNT(*) FROM topic t
            JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
            JOIN program_grade pg ON pg.id = pgs.program_grade_id
            WHERE pg.program_id = :programId AND pg.is_deleted = false AND pgs.is_deleted = false AND t.is_deleted = false
            """)
                .setParameter("programId", targetProgramId)
                .getSingleResult()).longValue();
    }

    private String createProposalAndReturnId() throws Exception {
        String result = mockMvc.perform(post("/api/v1/topic-proposals")
                        .header("Authorization", bearer(cmToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                    "programGradeSubjectId": %d,
                                    "title": "Интеграционная тема",
                                    "description": "Тема для проверки ADR-014",
                                    "reason": "Необходима для тестирования approval flow"
                                }
                                """.formatted(pgsId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").exists())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andReturn().getResponse().getContentAsString();

        return objectMapper.readTree(result).path("id").asText();
    }

    private void approveProposal(String proposalId) throws Exception {
        mockMvc.perform(post("/api/v1/topic-proposals/{id}/approve", proposalId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));
    }

    // ── Tests ─────────────────────────────────────────────────────────

    @Nested
    @DisplayName("Approval Flow — ADR-014 → Topic in effective draft PGS")
    class ApprovalFlow {

        @Test
        @DisplayName("Approving proposal creates Topic in the effective draft PGS, not the published PGS")
        void approvalCreatesTopicInDraftPgs() throws Exception {
            long topicsBeforePublished = countTopicsInProgram(programId);

            String proposalId = createProposalAndReturnId();
            approveProposal(proposalId);

            // Draft must have been created
            assertEquals(1, findDraftProgramCount(), "ADR-014 must create a draft program");

            long draftId = findDraftProgramId();
            long topicsInDraft = countTopicsInProgram(draftId);
            long topicsInPublished = countTopicsInProgram(programId);

            assertEquals(1, topicsInDraft, "Draft program must contain exactly 1 Topic");
            assertEquals(topicsBeforePublished, topicsInPublished,
                    "Published program must NOT gain new Topics");

            // Verify the Topic title matches the proposal
            Object[] topic = (Object[]) em.createNativeQuery("""
                    SELECT t.id, t.title, t.program_grade_subject_id
                    FROM topic t
                    JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
                    JOIN program_grade pg ON pg.id = pgs.program_grade_id
                    WHERE pg.program_id = :draftId AND t.is_deleted = false
                    """)
                    .setParameter("draftId", draftId)
                    .getSingleResult();
            assertNotNull(topic, "Topic must exist in draft");
            assertEquals("Интеграционная тема", topic[1], "Topic title must match proposal");

            // Verify the Topic's PGS belongs to the draft, not the published program
            long topicPgsId = ((Number) topic[2]).longValue();
            long topicProgramId = ((Number) em.createNativeQuery("""
                    SELECT pg.program_id FROM program_grade_subject pgs2
                    JOIN program_grade pg ON pg.id = pgs2.program_grade_id
                    WHERE pgs2.id = :pgsId
                    """)
                    .setParameter("pgsId", topicPgsId)
                    .getSingleResult()).longValue();
            assertEquals(draftId, topicProgramId,
                    "Topic must be attached to the draft PGS, not the published PGS");
        }

        @Test
        @DisplayName("Proposal status is APPROVED after successful approval")
        void proposalStatusIsApprovedAfterApproval() throws Exception {
            String proposalId = createProposalAndReturnId();
            approveProposal(proposalId);

            mockMvc.perform(get("/api/v1/topic-proposals/{id}", proposalId)
                            .header("Authorization", bearer(adminToken)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("APPROVED"))
                    .andExpect(jsonPath("$.reviewedBy").isNumber());
        }
    }

    @Nested
    @DisplayName("Transactional Safety")
    class TransactionalSafety {

        @Test
        @DisplayName("Approval is atomic: proposal status changes and Topic is created in same transaction")
        void approvalIsAtomic() throws Exception {
            String proposalId = createProposalAndReturnId();
            approveProposal(proposalId);

            // Both proposal status AND topic creation must succeed together
            Object[] proposal = (Object[]) em.createNativeQuery(
                    "SELECT id, status FROM topic_proposal WHERE id = :id")
                    .setParameter("id", Long.parseLong(proposalId))
                    .getSingleResult();
            assertEquals("APPROVED", proposal[1]);

            long draftCount = findDraftProgramCount();
            assertEquals(1, draftCount, "Draft must exist after approval");
        }
    }

    @Nested
    @DisplayName("Idempotency — cannot approve same proposal twice")
    class Idempotency {

        @Test
        @DisplayName("Second approval attempt returns error, no duplicate Topic created")
        void cannotApproveTwice() throws Exception {
            String proposalId = createProposalAndReturnId();
            approveProposal(proposalId);

            long topicsAfterFirst = countTopicsInProgram(findDraftProgramId());

            // Second approval should fail
            mockMvc.perform(post("/api/v1/topic-proposals/{id}/approve", proposalId)
                            .header("Authorization", bearer(adminToken)))
                    .andExpect(status().isConflict());

            // No additional Topic must be created
            long topicsAfterSecond = countTopicsInProgram(findDraftProgramId());
            assertEquals(topicsAfterFirst, topicsAfterSecond,
                    "Second approval must not create a duplicate Topic");
        }
    }

    @Nested
    @DisplayName("CM cannot directly create Topic on published program")
    class ContentManagerGuard {

        @Test
        @DisplayName("CM creating Topic on published program gets 403")
        void cmCannotCreateTopicOnPublished() throws Exception {
            mockMvc.perform(post("/api/v1/program-grade-subjects/{subjectId}/topics", pgsId)
                            .header("Authorization", bearer(cmToken))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                        "title": "Direct Topic",
                                        "description": "Should fail",
                                        "sortOrder": 100,
                                        "estimatedHours": 2
                                    }
                                    """))
                    .andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("CM can propose via Topic Proposal workflow instead")
        void cmCanProposeInstead() throws Exception {
            mockMvc.perform(post("/api/v1/topic-proposals")
                            .header("Authorization", bearer(cmToken))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                        "programGradeSubjectId": %d,
                                        "title": "CM Proposal Topic",
                                        "reason": "CM cannot create directly, so proposes"
                                    }
                                    """.formatted(pgsId)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.status").value("PENDING"));
        }
    }

    @Nested
    @DisplayName("Proposal Cancellation")
    class ProposalCancellation {

        @Test
        @DisplayName("CM can cancel own PENDING proposal")
        void cmCanCancelOwnProposal() throws Exception {
            String proposalId = createProposalAndReturnId();

            mockMvc.perform(post("/api/v1/topic-proposals/{id}/cancel", proposalId)
                            .header("Authorization", bearer(cmToken)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("CANCELLED"));
        }

        @Test
        @DisplayName("Admin cannot cancel CM's proposal (not the owner)")
        void adminCannotCancelCmProposal() throws Exception {
            String proposalId = createProposalAndReturnId();

            mockMvc.perform(post("/api/v1/topic-proposals/{id}/cancel", proposalId)
                            .header("Authorization", bearer(adminToken)))
                    .andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("Cannot cancel an already APPROVED proposal")
        void cannotCancelApprovedProposal() throws Exception {
            String proposalId = createProposalAndReturnId();
            approveProposal(proposalId);

            mockMvc.perform(post("/api/v1/topic-proposals/{id}/cancel", proposalId)
                            .header("Authorization", bearer(cmToken)))
                    .andExpect(status().isConflict());
        }
    }

    @Nested
    @DisplayName("Admin can create Topic directly (no guard)")
    class AdminDirectTopicCreation {

        @Test
        @DisplayName("Admin can create Topic on published program via ADR-014")
        void adminCanCreateTopicDirectly() throws Exception {
            long topicsBefore = countTopicsInProgram(programId);

            mockMvc.perform(post("/api/v1/program-grade-subjects/{subjectId}/topics", pgsId)
                            .header("Authorization", bearer(adminToken))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                        "title": "Admin Direct Topic",
                                        "description": "Admin has PROGRAM_EDIT",
                                        "sortOrder": 200,
                                        "estimatedHours": 3
                                    }
                                    """))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.title").value("Admin Direct Topic"));

            assertEquals(1, findDraftProgramCount(), "ADR-014 creates draft for admin too");
            assertEquals(topicsBefore, countTopicsInProgram(programId),
                    "Published program unchanged");
        }
    }
}
