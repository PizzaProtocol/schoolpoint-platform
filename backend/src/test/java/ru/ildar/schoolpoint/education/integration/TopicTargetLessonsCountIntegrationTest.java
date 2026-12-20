package ru.ildar.schoolpoint.education.integration;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * BE-3.3: PUT /api/v1/program-grade-subjects/{subjectId}/topics/{id} —
 * семантика сохранения override / сброса null для {@code target_lessons_count}.
 *
 * <p>Зафиксирована семантика full replacement (PUT):
 * <ul>
 *   <li>целое число 1..50 → сохраняется в БД и возвращается в ответе;</li>
 *   <li>явный {@code null} → в БД пишется NULL (override сброшен);</li>
 *   <li>поле отсутствует в теле → трактуется как {@code null}, в БД пишется NULL.</li>
 * </ul>
 * Тесты проверяют реальное значение колонки {@code topic.target_lessons_count}
 * через JDBC после выполнения HTTP-запроса.
 */
@DisplayName("Topic targetLessonsCount: сохранение, сброс null и отсутствие поля (PUT)")
class TopicTargetLessonsCountIntegrationTest extends BaseIntegrationTest {

    private static final String ADMIN_PASSWORD = "admin123";
    private static final AtomicLong SEQ = new AtomicLong();
    private static final int INITIAL_TARGET_LESSONS_COUNT = 10;

    @PersistenceContext
    private EntityManager em;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private String adminToken;
    private Long userId;
    private Long subjectId;
    private Long topicId;

    @BeforeEach
    void setUp() throws Exception {
        long n = SEQ.incrementAndGet();
        String adminEmail = "target-lessons-admin-" + n + "@test.com";

        testUserFactory.createSystemAdmin(adminEmail, ADMIN_PASSWORD);
        adminToken = identityTestHelper.loginAndGetToken(adminEmail, ADMIN_PASSWORD);
        userId = ((Number) em.createNativeQuery("SELECT id FROM users WHERE email = :email")
                .setParameter("email", adminEmail)
                .getSingleResult()).longValue();

        Long educationSystemId = insertEducationSystem(userId);
        Long subjectTypeId = insertSubjectType(educationSystemId, userId);
        Long subjectDictionaryId = insertSubject(subjectTypeId);
        Long programId = insertProgram(educationSystemId, userId);
        Long gradeLevelId = insertGradeLevel(educationSystemId, userId);
        insertProgramGrade(programId, gradeLevelId, userId);
        subjectId = insertProgramGradeSubject(programId, subjectDictionaryId, gradeLevelId, userId);
        topicId = insertTopic(subjectId, userId, INITIAL_TARGET_LESSONS_COUNT);
    }

    @Test
    @DisplayName("передано число → в БД target_lessons_count = число, в ответе targetLessonsCount = число")
    void putNumber_persistsValueAndReturnsIt() throws Exception {
        putTopic("""
                {
                  "title": "Обновлённая тема",
                  "description": "Новое описание",
                  "sortOrder": 1,
                  "estimatedHours": 5,
                  "targetLessonsCount": 17
                }
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Обновлённая тема"))
                .andExpect(jsonPath("$.estimatedHours").value(5))
                .andExpect(jsonPath("$.targetLessonsCount").value(17));

        assertThat(readTargetLessonsCountFromDb()).isEqualTo(17);

        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics/{id}", subjectId, topicId)
                        .header("Authorization", identityTestHelper.bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(17));
    }

    @Test
    @DisplayName("передан null → в БД NULL, в ответе targetLessonsCount = null (override сброшен)")
    void putExplicitNull_resetsOverrideInDbAndResponse() throws Exception {
        assertThat(readTargetLessonsCountFromDb()).isEqualTo(INITIAL_TARGET_LESSONS_COUNT);

        putTopic("""
                {
                  "title": "Тема без override",
                  "description": "Описание",
                  "sortOrder": 1,
                  "estimatedHours": 5,
                  "targetLessonsCount": null
                }
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(nullValue()));

        assertThat(readTargetLessonsCountFromDb()).isNull();

        JsonNode persisted = getTopicJson();
        assertThat(persisted.has("targetLessonsCount"))
                .as("GET after reset must contain targetLessonsCount key with JSON null")
                .isTrue();
        assertThat(persisted.get("targetLessonsCount").isNull()).isTrue();
    }

    @Test
    @DisplayName("поле отсутствует в теле → full replacement трактует как null: в БД NULL, в ответе null")
    void putMissingField_resetsOverrideAsFullReplacement() throws Exception {
        assertThat(readTargetLessonsCountFromDb()).isEqualTo(INITIAL_TARGET_LESSONS_COUNT);

        // Raw JSON без ключа targetLessonsCount (не сериализация DTO с null).
        putTopic("""
                {
                  "title": "Тема без поля",
                  "description": "Описание",
                  "sortOrder": 1,
                  "estimatedHours": 5
                }
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(nullValue()));

        assertThat(readTargetLessonsCountFromDb()).isNull();

        JsonNode persisted = getTopicJson();
        assertThat(persisted.has("targetLessonsCount"))
                .as("GET after omitted-field reset must contain targetLessonsCount key with JSON null")
                .isTrue();
        assertThat(persisted.get("targetLessonsCount").isNull()).isTrue();
    }

    @Test
    @DisplayName("после сброса null значение снова устанавливается числом, и наоборот")
    void resetThenSetAgain_andSetThenReset() throws Exception {
        putTopic(bodyWithTarget(8))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(8));
        assertThat(readTargetLessonsCountFromDb()).isEqualTo(8);

        putTopic(bodyWithTarget(null))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(nullValue()));
        assertThat(readTargetLessonsCountFromDb()).isNull();

        putTopic(bodyWithTarget(26))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(26));
        assertThat(readTargetLessonsCountFromDb()).isEqualTo(26);

        putTopic(bodyWithTarget(null))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(nullValue()));
        assertThat(readTargetLessonsCountFromDb()).isNull();
    }

    private ResultActions putTopic(String body) throws Exception {
        return mockMvc.perform(put("/api/v1/program-grade-subjects/{subjectId}/topics/{id}", subjectId, topicId)
                .header("Authorization", identityTestHelper.bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private JsonNode getTopicJson() throws Exception {
        MvcResult result = mockMvc.perform(
                        get("/api/v1/program-grade-subjects/{subjectId}/topics/{id}", subjectId, topicId)
                                .header("Authorization", identityTestHelper.bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private String bodyWithTarget(Integer targetLessonsCount) {
        String rawValue = targetLessonsCount == null ? "null" : targetLessonsCount.toString();
        return """
                {
                  "title": "Тема",
                  "description": "Описание",
                  "sortOrder": 1,
                  "estimatedHours": 5,
                  "targetLessonsCount": %s
                }
                """.formatted(rawValue);
    }

    private Integer readTargetLessonsCountFromDb() {
        em.flush();
        em.clear();
        return jdbcTemplate.queryForObject(
                "SELECT target_lessons_count FROM topic WHERE id = ?",
                Integer.class,
                topicId);
    }

    // ── Fixture helpers ───────────────────────────────────────────

    private String uniqueCode(String prefix) {
        return prefix + SEQ.incrementAndGet();
    }

    private Long insertEducationSystem(Long userId) {
        String code = uniqueCode("ES-TL-").toUpperCase();
        em.createNativeQuery("""
                INSERT INTO education_system (code, name, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'Target Lessons Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertProgram(Long educationSystemId, Long userId) {
        String title = "Target Lessons Program " + uniqueCode("");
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
        String code = uniqueCode("gltl");
        em.createNativeQuery("""
                INSERT INTO grade_level (code, name, level, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'Grade ' || :code, 1, 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code)
                .setParameter("esId", educationSystemId)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM grade_level WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertSubjectType(Long educationSystemId, Long userId) {
        String code = uniqueCode("sttl");
        em.createNativeQuery("""
                INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
                VALUES (:code, :name, :nameKey, 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code)
                .setParameter("name", "Target Lessons Type " + code)
                .setParameter("nameKey", "key.tl.type." + code)
                .setParameter("esId", educationSystemId)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_type WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertSubject(Long subjectTypeId) {
        String name = "Target Lessons Subject " + uniqueCode("");
        em.createNativeQuery("""
                INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
                VALUES (:name, :nameKey, :typeId, 1, true, NOW(), NOW())
                """)
                .setParameter("name", name)
                .setParameter("nameKey", "key.tl.subject." + SEQ.incrementAndGet())
                .setParameter("typeId", subjectTypeId)
                .executeUpdate();
        return ((Number) em.createNativeQuery(
                "SELECT id FROM subject_dictionary WHERE name = :name AND subject_type_id = :typeId")
                .setParameter("name", name)
                .setParameter("typeId", subjectTypeId)
                .getSingleResult()).longValue();
    }

    private void insertProgramGrade(Long programId, Long gradeLevelId, Long userId) {
        em.createNativeQuery("""
                INSERT INTO program_grade (program_id, grade_level_id, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:programId, :gradeLevelId, 1, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("programId", programId)
                .setParameter("gradeLevelId", gradeLevelId)
                .setParameter("userId", userId)
                .executeUpdate();
    }

    private Long insertProgramGradeSubject(Long programId, Long subjectDictionaryId,
                                           Long gradeLevelId, Long userId) {
        Long programGradeId = ((Number) em.createNativeQuery(
                "SELECT id FROM program_grade WHERE program_id = :programId AND grade_level_id = :gradeLevelId")
                .setParameter("programId", programId)
                .setParameter("gradeLevelId", gradeLevelId)
                .getSingleResult()).longValue();
        em.createNativeQuery("""
                INSERT INTO program_grade_subject (program_grade_id, subject_id, sort_order, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:pgId, :subjectId, 1, true, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("pgId", programGradeId)
                .setParameter("subjectId", subjectDictionaryId)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery(
                "SELECT id FROM program_grade_subject WHERE program_grade_id = :pgId AND subject_id = :subjectId")
                .setParameter("pgId", programGradeId)
                .setParameter("subjectId", subjectDictionaryId)
                .getSingleResult()).longValue();
    }

    private Long insertTopic(Long subjectId, Long userId, Integer targetLessonsCount) {
        String code = uniqueCode("t-tl-");
        em.createNativeQuery("""
                INSERT INTO topic (
                    program_grade_subject_id, code, title, sort_order, status, visibility_scope,
                    current_version, is_deleted, version, created_by, updated_by, created_at, updated_at,
                    target_lessons_count
                )
                VALUES (
                    :subjectId, :code, 'Тема', 1, 'DRAFT', 'PRIVATE',
                    1, false, 0, :userId, :userId, NOW(), NOW(),
                    :targetLessonsCount
                )
                """)
                .setParameter("subjectId", subjectId)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .setParameter("targetLessonsCount", targetLessonsCount)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM topic WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }
}
