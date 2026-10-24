package ru.ildar.schoolpoint.education.integration;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Phase 5.7: удаление программы — soft-delete по контракту API.
 * <p>
 * <ul>
 *   <li>DRAFT / ARCHIVED без активного содержимого — soft-delete
 *       ({@code is_deleted=true}, строка остаётся, дети нетронуты), {@code 204};</li>
 *   <li>программа с активными топиками/уроками — {@code 409 RESOURCE_HAS_ACTIVE_CHILDREN},
 *       без мутаций;</li>
 *   <li>PUBLISHED — запрещено, {@code 409 PROGRAM_DELETE_PUBLISHED_FORBIDDEN};</li>
 *   <li>удалённая программа восстанавливается штатным restore.</li>
 * </ul>
 * Hard-delete каскад удалён: дети (топики, уроки, документы, homework, assets)
 * имеют собственный lifecycle и остаются нетронутыми.
 */
class ProgramDeletionIntegrationTest extends BaseIntegrationTest {

    private static final String ADMIN_EMAIL = "delete-admin@test.com";
    private static final String ADMIN_PASSWORD = "admin123";

    private String adminToken;

    private Long userId;
    private Long educationSystemId;
    private Long programId;
    private Long programGradeId;
    private Long programGradeSubjectId;
    private Long gradeLevelId;
    private Long subjectTypeId;
    private Long subjectId;

    private long seq = 0;

    @PersistenceContext
    private EntityManager em;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createAdministrator(ADMIN_EMAIL, ADMIN_PASSWORD);
        adminToken = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);

        userId = insertUser();
        educationSystemId = insertEducationSystem(userId);
        programId = insertProgram(educationSystemId, userId);
        gradeLevelId = insertGradeLevel(educationSystemId, userId);
        programGradeId = insertProgramGrade(programId, gradeLevelId, userId);
        subjectTypeId = insertSubjectType(educationSystemId, userId);
        subjectId = insertSubject();
        programGradeSubjectId = insertProgramGradeSubject(programGradeId, subjectId);
    }

    // ── Fixtures ──────────────────────────────────────────────────────

    private String uniqueCode() {
        return "del-" + (++seq);
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }

    private Long insertUser() {
        return ((Number) em.createNativeQuery("SELECT id FROM users WHERE email = :email")
                .setParameter("email", ADMIN_EMAIL)
                .getSingleResult()).longValue();
    }

    private Long insertEducationSystem(Long userId) {
        String code = "ES-" + uniqueCode().toUpperCase();
        em.createNativeQuery("""
            INSERT INTO education_system (code, name, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'Deletion Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertProgram(Long educationSystemId, Long userId) {
        String title = "Deletion Test Program " + uniqueCode();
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

    private Long insertGradeLevel(Long educationSystemId, Long userId) {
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

    private Long insertProgramGrade(Long programId, Long gradeLevelId, Long userId) {
        em.createNativeQuery("""
            INSERT INTO program_grade (program_id, grade_level_id, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:programId, :gradeLevelId, 1, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("programId", programId)
                .setParameter("gradeLevelId", gradeLevelId)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery(
                "SELECT id FROM program_grade WHERE program_id = :programId AND grade_level_id = :gradeLevelId")
                .setParameter("programId", programId)
                .setParameter("gradeLevelId", gradeLevelId)
                .getSingleResult()).longValue();
    }

    private Long insertSubjectType(Long educationSystemId, Long userId) {
        String code = "st" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'Deletion Type', 'key.del.type', 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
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
        String name = "Deletion Subject " + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (:name, 'key.del.subject', :typeId, :sort, true, NOW(), NOW())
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

    private Long insertProgramGradeSubject(Long programGradeId, Long subjectId) {
        em.createNativeQuery("""
            INSERT INTO program_grade_subject (program_grade_id, subject_id, sort_order, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:pgId, :subjectId, 1, true, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("pgId", programGradeId)
                .setParameter("subjectId", subjectId)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery(
                "SELECT id FROM program_grade_subject WHERE program_grade_id = :pgId AND subject_id = :subjectId")
                .setParameter("pgId", programGradeId)
                .setParameter("subjectId", subjectId)
                .getSingleResult()).longValue();
    }

    private Long insertTopic(Long programGradeSubjectId) {
        String code = "t" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, visibility_scope, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:pgsId, :code, 'Deletion Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("pgsId", programGradeSubjectId)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM topic WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertLesson(Long topicId) {
        String code = "l" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO lesson (topic_id, code, title, status, sort_order, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:topicId, :code, 'Deletion Lesson', 'DRAFT', 1, 1, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("topicId", topicId)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM lesson WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertActivity(Long lessonId) {
        String code = "a" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO activity (lesson_id, code, title, activity_type, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:lessonId, :code, 'Deletion Activity', 'TASK', 1, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("lessonId", lessonId)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM activity WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private void publishProgram(Long programId) throws Exception {
        mockMvc.perform(post("/api/v1/programs/{id}/publish", programId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
    }

    private JsonNode createDraft(Long programId) throws Exception {
        String response = mockMvc.perform(post("/api/v1/programs/{id}/draft", programId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response);
    }

    private void deleteProgram(Long programId) throws Exception {
        mockMvc.perform(delete("/api/v1/programs/{id}", programId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isNoContent());
        em.flush();
    }

    private int countRows(String sql, Long programId) {
        return ((Number) em.createNativeQuery(sql)
                .setParameter("programId", programId)
                .getSingleResult()).intValue();
    }

    private int countProgramGrades(Long programId) {
        return countRows("SELECT COUNT(*) FROM program_grade WHERE program_id = :programId", programId);
    }

    private int countSubjects(Long programId) {
        return countRows("""
                SELECT COUNT(*) FROM program_grade_subject WHERE program_grade_id IN (
                    SELECT id FROM program_grade WHERE program_id = :programId)
                """, programId);
    }

    private int countTopics(Long programId) {
        return countRows("""
                SELECT COUNT(*) FROM topic WHERE program_grade_subject_id IN (
                    SELECT pgs.id FROM program_grade_subject pgs
                    JOIN program_grade pg ON pg.id = pgs.program_grade_id
                    WHERE pg.program_id = :programId)
                """, programId);
    }

    private int countLessons(Long programId) {
        return countRows("""
                SELECT COUNT(*) FROM lesson WHERE topic_id IN (
                    SELECT t.id FROM topic t
                    JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
                    JOIN program_grade pg ON pg.id = pgs.program_grade_id
                    WHERE pg.program_id = :programId)
                """, programId);
    }

    private int countActivities(Long programId) {
        return countRows("""
                SELECT COUNT(*) FROM activity WHERE lesson_id IN (
                    SELECT l.id FROM lesson l
                    JOIN topic t ON t.id = l.topic_id
                    JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
                    JOIN program_grade pg ON pg.id = pgs.program_grade_id
                    WHERE pg.program_id = :programId)
                """, programId);
    }

    private int countProgramRows(Long programId) {
        return countRows("SELECT COUNT(*) FROM education_program WHERE id = :programId", programId);
    }

    private boolean isProgramDeleted(Long programId) {
        return (Boolean) em.createNativeQuery(
                        "SELECT is_deleted FROM education_program WHERE id = :programId")
                .setParameter("programId", programId)
                .getSingleResult();
    }

    private int countDocuments(Long lessonId) {
        return ((Number) em.createNativeQuery(
                        "SELECT COUNT(*) FROM lesson_document WHERE lesson_id = :lessonId AND is_deleted = false")
                .setParameter("lessonId", lessonId)
                .getSingleResult()).intValue();
    }

    private void insertTextDocument(Long lessonId) {
        em.createNativeQuery("""
                INSERT INTO lesson_document
                    (lesson_id, document_version, lock_version, schema_version, status, content,
                     created_by, updated_by, created_at, updated_at, is_deleted)
                VALUES (:lessonId, 1, 0, 1, 'DRAFT',
                    '{"schemaVersion": 1, "blocks": []}',
                    :userId, :userId, NOW(), NOW(), false)
                """)
                .setParameter("lessonId", lessonId)
                .setParameter("userId", userId)
                .executeUpdate();
    }

    private void deleteProgramExpectingConflict(Long programId) throws Exception {
        mockMvc.perform(delete("/api/v1/programs/{id}", programId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RESOURCE_HAS_ACTIVE_CHILDREN"));
        em.flush();
    }

    // ── DRAFT ─────────────────────────────────────────────────────────

    @Test
    void deleteEmptyDraft_returns204AndSoftDeletesProgram() throws Exception {
        Long emptyProgramId = insertProgram(educationSystemId, userId);

        deleteProgram(emptyProgramId);

        assertEquals(1, countProgramRows(emptyProgramId));
        assertEquals(true, isProgramDeleted(emptyProgramId));
        mockMvc.perform(get("/api/v1/programs/{id}", emptyProgramId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isNotFound());
    }

    @Test
    void deleteDraftWithContent_returns409AndKeepsEverything() throws Exception {
        Long topicId = insertTopic(programGradeSubjectId);
        Long lessonId = insertLesson(topicId);
        insertActivity(lessonId);
        insertTextDocument(lessonId);

        assertEquals(1, countTopics(programId));
        assertEquals(1, countLessons(programId));
        assertEquals(1, countDocuments(lessonId));

        deleteProgramExpectingConflict(programId);

        assertEquals(1, countProgramRows(programId));
        assertEquals(false, isProgramDeleted(programId));
        assertEquals(1, countTopics(programId));
        assertEquals(1, countLessons(programId));
        assertEquals(1, countActivities(programId));
        assertEquals(1, countDocuments(lessonId));
    }

    @Test
    void deleteThenRestore_roundtripPreservesHierarchy() throws Exception {
        Long emptyProgramId = insertProgram(educationSystemId, userId);
        deleteProgram(emptyProgramId);
        assertEquals(true, isProgramDeleted(emptyProgramId));

        mockMvc.perform(post("/api/v1/programs/{id}/restore", emptyProgramId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());

        assertEquals(false, isProgramDeleted(emptyProgramId));
        mockMvc.perform(get("/api/v1/programs/{id}", emptyProgramId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
    }

    @Test
    void deleteTwice_secondReturns404() throws Exception {
        Long emptyProgramId = insertProgram(educationSystemId, userId);
        deleteProgram(emptyProgramId);

        mockMvc.perform(delete("/api/v1/programs/{id}", emptyProgramId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isNotFound());
    }

    // ── ARCHIVED ──────────────────────────────────────────────────────

    @Test
    void deleteArchivedProgram_returns204AndSoftDeletes() throws Exception {
        Long archivedProgramId = insertProgram(educationSystemId, userId);
        Long archivedGradeLevelId = insertGradeLevel(educationSystemId, userId);
        insertProgramGrade(archivedProgramId, archivedGradeLevelId, userId);

        mockMvc.perform(post("/api/v1/programs/{id}/archive", archivedProgramId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ARCHIVED"));

        deleteProgram(archivedProgramId);

        assertEquals(1, countProgramRows(archivedProgramId));
        assertEquals(true, isProgramDeleted(archivedProgramId));
        assertEquals(1, countProgramGrades(archivedProgramId));
    }

    @Test
    void deleteArchivedProgramWithContent_returns409() throws Exception {
        insertTopic(programGradeSubjectId);
        publishProgram(programId);

        JsonNode draft = createDraft(programId);
        publishProgram(draft.get("id").asLong());

        mockMvc.perform(get("/api/v1/programs/{id}", programId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ARCHIVED"));

        deleteProgramExpectingConflict(programId);

        assertEquals(false, isProgramDeleted(programId));
        assertEquals(1, countTopics(programId));
    }

    // ── PUBLISHED ─────────────────────────────────────────────────────

    @Test
    void deletePublishedProgram_returns409WithForbiddenCode() throws Exception {
        Long topicId = insertTopic(programGradeSubjectId);
        Long lessonId = insertLesson(topicId);
        insertActivity(lessonId);
        publishProgram(programId);

        mockMvc.perform(delete("/api/v1/programs/{id}", programId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PROGRAM_DELETE_PUBLISHED_FORBIDDEN"));

        assertEquals(1, countProgramRows(programId));
        assertEquals(1, countProgramGrades(programId));
        assertEquals(1, countSubjects(programId));
        assertEquals(1, countTopics(programId));
        assertEquals(1, countLessons(programId));
        assertEquals(1, countActivities(programId));

        assertPublishedVersion(programId, 1);
    }

    private void assertPublishedVersion(Long programId, int expected) {
        int publishedVersion = ((Number) em.createNativeQuery(
                "SELECT published_version FROM education_program WHERE id = :programId")
                .setParameter("programId", programId)
                .getSingleResult()).intValue();
        assertEquals(expected, publishedVersion);
    }
}
