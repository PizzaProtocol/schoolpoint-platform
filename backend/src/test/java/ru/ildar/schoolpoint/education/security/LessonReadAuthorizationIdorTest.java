package ru.ildar.schoolpoint.education.security;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * IDOR / cross-user read-access tests for Lesson export and document endpoints.
 *
 * <p>Proves:
 * <ul>
 *   <li>User B with {@code LESSON_VIEW} can read/export User A's accessible lesson</li>
 *   <li>Deleted lessons remain inaccessible (404)</li>
 *   <li>Non-existent lessons remain inaccessible (404)</li>
 *   <li>Wrong structural scope (wrong topicId) is rejected (404)</li>
 *   <li>Users without {@code LESSON_VIEW} are rejected (403)</li>
 * </ul>
 *
 * <p>These tests verify that the Lesson read-access policy matches the canonical
 * {@code GET /topics/{topicId}/lessons/{id}} policy: any user with {@code LESSON_VIEW}
 * can read any non-deleted lesson within the correct topic scope.
 */
@TestPropertySource(properties = "schoolpoint.media.storage-path=${java.io.tmpdir}/schoolpoint-it-idor-media")
@DisplayName("Lesson Read Authorization: IDOR Prevention and Cross-User Access")
class LessonReadAuthorizationIdorTest extends BaseIntegrationTest {

    private static final String USER_A_EMAIL = "idor-user-a@test.com";
    private static final String USER_A_PASSWORD = "userA123";
    private static final String USER_B_EMAIL = "idor-user-b@test.com";
    private static final String USER_B_PASSWORD = "userB123";
    private static final String STUDENT_EMAIL = "idor-student@test.com";
    private static final String STUDENT_PASSWORD = "student123";

    private String userAToken;
    private String userBToken;
    private String studentToken;

    private Long userAId;
    private Long userBId;

    private Long topicA;
    private Long topicB;
    private Long lessonInTopicA;
    private Long lessonInTopicB;

    @PersistenceContext
    private EntityManager em;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createSystemAdmin(USER_A_EMAIL, USER_A_PASSWORD);
        testUserFactory.createSystemAdmin(USER_B_EMAIL, USER_B_PASSWORD);
        testUserFactory.createStudent(STUDENT_EMAIL, STUDENT_PASSWORD);

        userAToken = identityTestHelper.loginAndGetToken(USER_A_EMAIL, USER_A_PASSWORD);
        userBToken = identityTestHelper.loginAndGetToken(USER_B_EMAIL, USER_B_PASSWORD);
        studentToken = identityTestHelper.loginAndGetToken(STUDENT_EMAIL, STUDENT_PASSWORD);

        userAId = getUser_id(USER_A_EMAIL);
        userBId = getUser_id(USER_B_EMAIL);

        // Shared education hierarchy
        Long userId = userAId;
        Long esId = insertEducationSystem(userId);
        Long subjectTypeId = insertSubjectType(esId, userId);
        Long subjectId = insertSubject(subjectTypeId);
        Long programId = insertProgram(esId, userId);
        Long gradeLevelId = insertGradeLevel(esId, userId);
        insertProgramGrade(programId, gradeLevelId, userId);
        Long pgsId = insertProgramGradeSubject(programId, subjectId, gradeLevelId, userId);

        // Two topics in the same PGS
        topicA = insertTopic(pgsId, userId);
        topicB = insertTopic(pgsId, userId);

        // Lessons created by User A
        lessonInTopicA = insertLesson(topicA, userAId);
        lessonInTopicB = insertLesson(topicB, userAId);
    }

    // ── GET /topics/{topicId}/lessons/{id} — canonical read ──────────

    @Test
    @DisplayName("GET lesson: User B with LESSON_VIEW can read User A's lesson in same topic")
    void getLesson_userBCanReadUserALesson() throws Exception {
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{id}", String.valueOf(topicA), String.valueOf(lessonInTopicA))
                        .header("Authorization", bearer(userBToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(lessonInTopicA));
    }

    @Test
    @DisplayName("GET lesson: deleted lesson returns 404")
    void getLesson_deletedLesson_returnsNotFound() throws Exception {
        em.createNativeQuery("UPDATE lesson SET is_deleted = true, deleted_at = NOW() WHERE id = :id")
                .setParameter("id", lessonInTopicA).executeUpdate();

        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{id}", String.valueOf(topicA), String.valueOf(lessonInTopicA))
                        .header("Authorization", bearer(userAToken)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("GET lesson: non-existent lesson returns 404")
    void getLesson_nonExistentLesson_returnsNotFound() throws Exception {
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{id}", String.valueOf(topicA), "999999")
                        .header("Authorization", bearer(userAToken)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("GET lesson: wrong topicId (structural scope mismatch) returns 404")
    void getLesson_wrongTopicId_returnsNotFound() throws Exception {
        // lessonInTopicA belongs to topicA, but we request it under topicB
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{id}", String.valueOf(topicB), String.valueOf(lessonInTopicA))
                        .header("Authorization", bearer(userAToken)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("GET lesson: student without LESSON_VIEW returns 403")
    void getLesson_studentWithoutPermission_returnsForbidden() throws Exception {
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{id}", String.valueOf(topicA), String.valueOf(lessonInTopicA))
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isForbidden());
    }

    // ── GET /topics/{topicId}/lessons/{lessonId}/document — document read ──────────────

    @Test
    @DisplayName("GET document: User B with LESSON_VIEW can read User A's lesson document")
    void getDocument_userBCanReadUserALessonDocument() throws Exception {
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{lessonId}/document",
                                String.valueOf(topicA), String.valueOf(lessonInTopicA))
                        .header("Authorization", bearer(userBToken)))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("GET document: deleted lesson returns 404")
    void getDocument_deletedLesson_returnsNotFound() throws Exception {
        em.createNativeQuery("UPDATE lesson SET is_deleted = true, deleted_at = NOW() WHERE id = :id")
                .setParameter("id", lessonInTopicA).executeUpdate();

        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{lessonId}/document",
                                String.valueOf(topicA), String.valueOf(lessonInTopicA))
                        .header("Authorization", bearer(userAToken)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("GET document: non-existent lesson returns 404")
    void getDocument_nonExistentLesson_returnsNotFound() throws Exception {
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{lessonId}/document",
                                String.valueOf(topicA), "999999")
                        .header("Authorization", bearer(userAToken)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("GET document: wrong topicId (structural scope mismatch) returns 404")
    void getDocument_wrongTopicId_returnsNotFound() throws Exception {
        // lessonInTopicA belongs to topicA, but we request it under topicB
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{lessonId}/document",
                                String.valueOf(topicB), String.valueOf(lessonInTopicA))
                        .header("Authorization", bearer(userAToken)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("GET document: student without LESSON_VIEW returns 403")
    void getDocument_studentWithoutPermission_returnsForbidden() throws Exception {
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{lessonId}/document",
                                String.valueOf(topicA), String.valueOf(lessonInTopicA))
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isForbidden());
    }

    // ── GET /lessons/{lessonId}/export-document — lesson export ───────

    @Test
    @DisplayName("GET export: User B with LESSON_VIEW can export User A's lesson")
    void exportLesson_userBCanExportUserALesson() throws Exception {
        mockMvc.perform(get("/api/v1/lessons/{lessonId}/export-document", String.valueOf(lessonInTopicA))
                        .param("topicId", String.valueOf(topicA))
                        .header("Authorization", bearer(userBToken)))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("GET export: deleted lesson returns 404")
    void exportLesson_deletedLesson_returnsNotFound() throws Exception {
        em.createNativeQuery("UPDATE lesson SET is_deleted = true, deleted_at = NOW() WHERE id = :id")
                .setParameter("id", lessonInTopicA).executeUpdate();

        mockMvc.perform(get("/api/v1/lessons/{lessonId}/export-document", String.valueOf(lessonInTopicA))
                        .param("topicId", String.valueOf(topicA))
                        .header("Authorization", bearer(userAToken)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("GET export: non-existent lesson returns 404")
    void exportLesson_nonExistentLesson_returnsNotFound() throws Exception {
        mockMvc.perform(get("/api/v1/lessons/{lessonId}/export-document", "999999")
                        .param("topicId", String.valueOf(topicA))
                        .header("Authorization", bearer(userAToken)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("GET export: wrong topicId (structural scope mismatch) returns 404")
    void exportLesson_wrongTopicId_returnsNotFound() throws Exception {
        // lessonInTopicA belongs to topicA, but we export under topicB
        mockMvc.perform(get("/api/v1/lessons/{lessonId}/export-document", String.valueOf(lessonInTopicA))
                        .param("topicId", String.valueOf(topicB))
                        .header("Authorization", bearer(userAToken)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("GET export: missing topicId is rejected (required @RequestParam)")
    void exportLesson_missingTopicId_isRejected() throws Exception {
        mockMvc.perform(get("/api/v1/lessons/{lessonId}/export-document", String.valueOf(lessonInTopicA))
                        .header("Authorization", bearer(userAToken)))
                .andExpect(result -> {
                    int status = result.getResponse().getStatus();
                    if (status != 400 && status != 500) {
                        throw new AssertionError(
                                "Expected 400 or 500 for missing topicId, but got " + status);
                    }
                });
    }

    @Test
    @DisplayName("GET export: student without LESSON_VIEW returns 403")
    void exportLesson_studentWithoutPermission_returnsForbidden() throws Exception {
        mockMvc.perform(get("/api/v1/lessons/{lessonId}/export-document", String.valueOf(lessonInTopicA))
                        .param("topicId", String.valueOf(topicA))
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isForbidden());
    }

    // ── PUT /topics/{topicId}/lessons/{lessonId}/document — edit still requires ownership ──

    @Test
    @DisplayName("PUT document: User B (non-owner) is still rejected — edit authorization unchanged")
    void saveDraft_userBNonOwner_stillRejected() throws Exception {
        String content = """
                {"blocks": [{"type": "TEXT", "id": "b1", "data": {"children": [{"type": "text", "text": "hello"}]}}]}
                """;

        mockMvc.perform(put("/api/v1/topics/{topicId}/lessons/{lessonId}/document",
                                String.valueOf(topicA), String.valueOf(lessonInTopicA))
                        .header("Authorization", bearer(userBToken))
                        .contentType("application/json")
                        .content("{\"expectedDocumentVersion\": null, \"content\": %s}".formatted(content)))
                .andExpect(status().isForbidden());
    }

    // ── DB helpers ────────────────────────────────────────────────

    private long seq = 0;

    private String uniqueCode() {
        return "idor" + (++seq);
    }

    private Long getUser_id(String email) {
        return ((Number) em.createNativeQuery("SELECT id FROM users WHERE email = :email")
                .setParameter("email", email).getSingleResult()).longValue();
    }

    private Long insertEducationSystem(Long userId) {
        String code = "ES-" + uniqueCode().toUpperCase();
        em.createNativeQuery("""
                INSERT INTO education_system (code, name, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'IDOR Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertProgram(Long esId, Long userId) {
        String title = "IDOR Program " + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO education_program (education_system_id, title, current_version, is_archived, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:esId, :title, 1, false, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("esId", esId).setParameter("title", title).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery(
                "SELECT id FROM education_program WHERE title = :title AND education_system_id = :esId")
                .setParameter("title", title).setParameter("esId", esId).getSingleResult()).longValue();
    }

    private Long insertGradeLevel(Long esId, Long userId) {
        String code = "gl" + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO grade_level (code, name, level, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'Grade ' || :seq, :seq, :seq, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code).setParameter("seq", ++seq)
                .setParameter("esId", esId).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM grade_level WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSubjectType(Long esId, Long userId) {
        String code = "st" + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'IDOR Type', 'key.idor.type', 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code).setParameter("esId", esId).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_type WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSubject(Long subjectTypeId) {
        String name = "IDOR Subject " + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
                VALUES (:name, 'key.idor.subject', :typeId, 1, true, NOW(), NOW())
                """)
                .setParameter("name", name).setParameter("typeId", subjectTypeId)
                .executeUpdate();
        return ((Number) em.createNativeQuery(
                "SELECT id FROM subject_dictionary WHERE name = :name AND subject_type_id = :typeId")
                .setParameter("name", name).setParameter("typeId", subjectTypeId)
                .getSingleResult()).longValue();
    }

    private void insertProgramGrade(Long programId, Long gradeLevelId, Long userId) {
        em.createNativeQuery("""
                INSERT INTO program_grade (program_id, grade_level_id, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:programId, :gradeLevelId, 1, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("programId", programId).setParameter("gradeLevelId", gradeLevelId)
                .setParameter("userId", userId)
                .executeUpdate();
    }

    private Long insertProgramGradeSubject(Long programId, Long subjectId, Long gradeLevelId, Long userId) {
        Long pgId = ((Number) em.createNativeQuery(
                "SELECT id FROM program_grade WHERE program_id = :programId AND grade_level_id = :gradeLevelId")
                .setParameter("programId", programId).setParameter("gradeLevelId", gradeLevelId)
                .getSingleResult()).longValue();
        em.createNativeQuery("""
                INSERT INTO program_grade_subject (program_grade_id, subject_id, sort_order, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:pgId, :subjectId, 1, true, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("pgId", pgId).setParameter("subjectId", subjectId).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery(
                "SELECT id FROM program_grade_subject WHERE program_grade_id = :pgId AND subject_id = :subjectId")
                .setParameter("pgId", pgId).setParameter("subjectId", subjectId)
                .getSingleResult()).longValue();
    }

    private Long insertTopic(Long pgsId, Long userId) {
        String code = "t-" + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, visibility_scope, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:pgsId, :code, 'IDOR Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("pgsId", pgsId).setParameter("code", code).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM topic WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertLesson(Long topicId, Long userId) {
        String code = "l-" + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO lesson (topic_id, code, title, sort_order, status, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:topicId, :code, 'IDOR Lesson', 1, 'DRAFT', 1, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("topicId", topicId).setParameter("code", code).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM lesson WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }
}
