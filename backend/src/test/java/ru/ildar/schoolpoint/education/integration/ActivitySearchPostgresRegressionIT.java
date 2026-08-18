package ru.ildar.schoolpoint.education.integration;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Регрессионные тесты поиска активностей на реальном PostgreSQL.
 * <p>
 * Реальный PostgreSQL — единственная среда, воспроизводящая исходный дефект
 * {@code ERROR: function lower(bytea) does not exist} (H2 не воспроизводит).
 * Покрывает: null/empty/blank search, search по title/code, case-insensitive,
 * no-match и пустой урок — все должны возвращать HTTP 200.
 */
class ActivitySearchPostgresRegressionIT extends AbstractPostgresIntegrationTest {

    private static final String ADMIN_EMAIL = "asr-admin@test.com";
    private static final String ADMIN_PASSWORD = "admin123";

    private String adminToken;

    private Long lessonA;
    private Long lessonB;

    private long seq = 0;

    @PersistenceContext
    private EntityManager em;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createSystemAdmin(ADMIN_EMAIL, ADMIN_PASSWORD);
        adminToken = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);

        Long userId = insertUser();
        Long esId = insertEducationSystem(userId);
        Long subjectTypeId = insertSubjectType(esId, userId);
        Long subjectId = insertSubject(subjectTypeId);
        Long programId = insertProgram(esId, userId);
        Long gradeLevelId = insertGradeLevel(esId, userId);
        insertProgramGrade(programId, gradeLevelId, userId);
        Long pgsId = insertProgramGradeSubject(programId, subjectId, gradeLevelId, userId);
        Long topicA = insertTopic(pgsId, userId);
        Long topicB = insertTopic(pgsId, userId);
        lessonA = insertLesson(topicA, userId);
        lessonB = insertLesson(topicB, userId);
    }

    @Test
    @DisplayName("null search: HTTP 200, no lower(bytea), returns all activities")
    void listActivities_nullSearch_returnsAll() throws Exception {
        insertActivity(lessonA, "ACT-01", "Сложение чисел");

        mockMvc.perform(get("/api/v1/lessons/{lessonId}/activities", lessonA)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].code").value("ACT-01"));
    }

    @Test
    @DisplayName("empty search: HTTP 200, returns all activities")
    void listActivities_emptySearch_returnsAll() throws Exception {
        insertActivity(lessonA, "ACT-02", "Вычитание чисел");

        mockMvc.perform(get("/api/v1/lessons/{lessonId}/activities", lessonA)
                        .param("search", "")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content.length()").value(1));
    }

    @Test
    @DisplayName("blank search: HTTP 200, returns all activities")
    void listActivities_blankSearch_returnsAll() throws Exception {
        insertActivity(lessonA, "ACT-03", "Умножение чисел");

        mockMvc.perform(get("/api/v1/lessons/{lessonId}/activities", lessonA)
                        .param("search", "   ")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content.length()").value(1));
    }

    @Test
    @DisplayName("search by title: HTTP 200, returns matching activities")
    void listActivities_searchByTitle_returnsMatching() throws Exception {
        insertActivity(lessonA, "ACT-T1", "Сложение чисел");
        insertActivity(lessonA, "ACT-T2", "Вычитание чисел");

        mockMvc.perform(get("/api/v1/lessons/{lessonId}/activities", lessonA)
                        .param("search", "Сложение")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].code").value("ACT-T1"));
    }

    @Test
    @DisplayName("search by code: HTTP 200, returns matching activities")
    void listActivities_searchByCode_returnsMatching() throws Exception {
        insertActivity(lessonA, "MATH-01", "Арифметика");
        insertActivity(lessonA, "GEO-01", "Геометрия");

        mockMvc.perform(get("/api/v1/lessons/{lessonId}/activities", lessonA)
                        .param("search", "MATH")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].code").value("MATH-01"));
    }

    @Test
    @DisplayName("search is case-insensitive: HTTP 200, returns matching activities")
    void listActivities_caseInsensitive_returnsMatching() throws Exception {
        insertActivity(lessonA, "CASE-01", "Тест активность");

        mockMvc.perform(get("/api/v1/lessons/{lessonId}/activities", lessonA)
                        .param("search", "тест")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].code").value("CASE-01"));
    }

    @Test
    @DisplayName("no matches: HTTP 200, empty page")
    void listActivities_noMatches_returnsEmpty() throws Exception {
        insertActivity(lessonA, "ACT-NM", "Арифметика");

        mockMvc.perform(get("/api/v1/lessons/{lessonId}/activities", lessonA)
                        .param("search", "неуществует")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content").isEmpty());
    }

    @Test
    @DisplayName("lesson without activities: HTTP 200, empty page")
    void listActivities_emptyLesson_returnsEmpty() throws Exception {
        mockMvc.perform(get("/api/v1/lessons/{lessonId}/activities", lessonB)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content").isEmpty())
                .andExpect(jsonPath("$.totalElements").value(0));

        mockMvc.perform(get("/api/v1/lessons/{lessonId}/activities", lessonB)
                        .param("search", "anything")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content").isEmpty());
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }

    private String uniqueCode() {
        return "asr" + (++seq);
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
                VALUES (:code, 'ASR Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertProgram(Long esId, Long userId) {
        String title = "ASR Program " + uniqueCode();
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
        String code = "g" + uniqueCode();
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
        int sortOrder = (int) (10_000 + (++seq));
        em.createNativeQuery("""
                INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'ASR Type', 'key.asr.type', :sortOrder, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code).setParameter("sortOrder", sortOrder)
                .setParameter("esId", esId).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_type WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSubject(Long subjectTypeId) {
        String name = "ASR Subject " + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
                VALUES (:name, 'key.asr.subject', :typeId, 1, true, NOW(), NOW())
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
                VALUES (:pgsId, :code, 'ASR Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, :userId, :userId, NOW(), NOW())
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
                VALUES (:topicId, :code, 'ASR Lesson', 1, 'DRAFT', 1, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("topicId", topicId).setParameter("code", code).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM lesson WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private void insertActivity(Long lessonId, String code, String title) {
        Long userId = ((Number) em.createNativeQuery("SELECT id FROM users WHERE email = :email")
                .setParameter("email", ADMIN_EMAIL).getSingleResult()).longValue();
        int sortOrder = (int) (1_000 + (++seq));
        em.createNativeQuery("""
                INSERT INTO activity (lesson_id, code, title, description, activity_type, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:lessonId, :code, :title, 'desc', 'TASK', :sortOrder, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("lessonId", lessonId)
                .setParameter("code", code)
                .setParameter("title", title)
                .setParameter("sortOrder", sortOrder)
                .setParameter("userId", userId)
                .executeUpdate();
    }
}