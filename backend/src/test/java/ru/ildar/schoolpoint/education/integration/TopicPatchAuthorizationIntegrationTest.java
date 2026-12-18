package ru.ildar.schoolpoint.education.integration;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * BE-3.4: PATCH /api/v1/program-grade-subjects/{subjectId}/topics/{id} —
 * права доступа, ошибки и порядок проверок.
 *
 * <p>Зафиксированный контракт порядка проверок:
 * <ol>
 *   <li><b>Права</b> ({@code TOPIC_EDIT}) → 403 Forbidden. Проверяются на уровне
 *       security-фильтра до чтения/валидации тела запроса, поэтому
 *       {@code targetLessonsCount} (валидный или невалидный) не может «протащить»
 *       запрос дальше. Дублируется {@code @PreAuthorize} на контроллере.</li>
 *   <li><b>Существование темы</b> ({@code EditableStructureService.resolveTopic})
 *       → 404 Not Found.</li>
 *   <li><b>Валидация присутствующих полей тела</b> → 400 Bad Request
 *       (неизвестные поля, неверный тип, диапазон {@code targetLessonsCount} 1..50).</li>
 * </ol>
 *
 * <p>Тест использует двух принципалов: SYSTEM_ADMIN (есть {@code TOPIC_EDIT}) и
 * STUDENT (нет {@code TOPIC_EDIT}) — см. правило тестирования авторизации.
 */
@DisplayName("Topic PATCH: права доступа, ошибки и порядок проверок (BE-3.4)")
class TopicPatchAuthorizationIntegrationTest extends BaseIntegrationTest {

    private static final String ADMIN_PASSWORD = "admin123";
    private static final String STUDENT_PASSWORD = "student123";
    private static final AtomicLong SEQ = new AtomicLong();
    private static final int INITIAL_TARGET_LESSONS_COUNT = 10;
    private static final long NON_EXISTENT_TOPIC_ID = 999_999_999L;
    private static final String INITIAL_TITLE = "Исходная тема";

    @PersistenceContext
    private EntityManager em;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private String adminToken;
    private String studentToken;
    private Long userId;
    private Long subjectId;
    private Long topicId;

    @BeforeEach
    void setUp() throws Exception {
        long n = SEQ.incrementAndGet();
        String adminEmail = "patch-auth-admin-" + n + "@test.com";
        String studentEmail = "patch-auth-student-" + n + "@test.com";

        testUserFactory.createSystemAdmin(adminEmail, ADMIN_PASSWORD);
        testUserFactory.createStudent(studentEmail, STUDENT_PASSWORD);
        adminToken = identityTestHelper.loginAndGetToken(adminEmail, ADMIN_PASSWORD);
        studentToken = identityTestHelper.loginAndGetToken(studentEmail, STUDENT_PASSWORD);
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

    // ── 403: нет TOPIC_EDIT ────────────────────────────────────────

    @Test
    @DisplayName("1. Без прав, валидное тело без targetLessonsCount → 403, БД не изменена")
    void noPermission_validBodyWithoutTarget_returns403() throws Exception {
        patchTopic(studentToken, topicId, """
                {
                  "title": "Попытка без прав"
                }
                """)
                .andExpect(status().isForbidden());

        assertThat(readTargetLessonsCountFromDb()).isEqualTo(INITIAL_TARGET_LESSONS_COUNT);
        assertThat(readTitleFromDb()).isEqualTo(INITIAL_TITLE);
    }

    @Test
    @DisplayName("2. [Ключевой] Без прав + targetLessonsCount в теле → 403, поле не обходит проверку прав")
    void noPermission_targetLessonsCountInBody_returns403() throws Exception {
        patchTopic(studentToken, topicId, """
                {
                  "targetLessonsCount": 25
                }
                """)
                .andExpect(status().isForbidden());

        assertThat(readTargetLessonsCountFromDb()).isEqualTo(INITIAL_TARGET_LESSONS_COUNT);
    }

    @Test
    @DisplayName("2a. Без прав + невалидный targetLessonsCount (строка) → 403 до валидации/десериализации тела")
    void noPermission_invalidTargetType_returns403BeforeBodyValidation() throws Exception {
        patchTopic(studentToken, topicId, """
                {
                  "targetLessonsCount": "25"
                }
                """)
                .andExpect(status().isForbidden());

        assertThat(readTargetLessonsCountFromDb()).isEqualTo(INITIAL_TARGET_LESSONS_COUNT);
    }

    @Test
    @DisplayName("2b. Без прав + targetLessonsCount вне диапазона → 403 до валидации диапазона")
    void noPermission_targetOutOfRange_returns403BeforeBodyValidation() throws Exception {
        patchTopic(studentToken, topicId, """
                {
                  "targetLessonsCount": 0
                }
                """)
                .andExpect(status().isForbidden());

        assertThat(readTargetLessonsCountFromDb()).isEqualTo(INITIAL_TARGET_LESSONS_COUNT);
    }

    @Test
    @DisplayName("2c. Без прав + неизвестное поле → 403 до проверки контракта тела")
    void noPermission_unknownField_returns403BeforeBodyValidation() throws Exception {
        patchTopic(studentToken, topicId, """
                {
                  "targetLessonsCount": 20,
                  "unknownField": "x"
                }
                """)
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("4. Без прав + несуществующий {id} → 403 (права проверяются раньше существования)")
    void noPermission_nonExistentTopic_returns403() throws Exception {
        patchTopic(studentToken, NON_EXISTENT_TOPIC_ID, """
                {
                  "targetLessonsCount": 25
                }
                """)
                .andExpect(status().isForbidden());
    }

    // ── 404: с правами, тема не существует ─────────────────────────

    @Test
    @DisplayName("3. С правами + несуществующий {id} → 404")
    void withPermission_nonExistentTopic_returns404() throws Exception {
        patchTopic(adminToken, NON_EXISTENT_TOPIC_ID, """
                {
                  "targetLessonsCount": 25
                }
                """)
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("3a. С правами + несуществующий {id} + невалидный targetLessonsCount → 404 (существование раньше валидации)")
    void withPermission_nonExistentTopic_invalidTarget_returns404BeforeValidation() throws Exception {
        patchTopic(adminToken, NON_EXISTENT_TOPIC_ID, """
                {
                  "targetLessonsCount": 0
                }
                """)
                .andExpect(status().isNotFound());
    }

    // ── 200: с правами, тема существует, валидное тело ─────────────

    @Test
    @DisplayName("5. С правами + существующая тема + валидный targetLessonsCount → 200, значение сохранено")
    void withPermission_validTarget_returns200AndPersists() throws Exception {
        patchTopic(adminToken, topicId, """
                {
                  "targetLessonsCount": 25
                }
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(25))
                .andExpect(jsonPath("$.title").value(INITIAL_TITLE))
                .andExpect(jsonPath("$.sortOrder").value(1));

        assertThat(readTargetLessonsCountFromDb()).isEqualTo(25);

        JsonNode persisted = getTopicJson();
        assertThat(persisted.get("targetLessonsCount").asInt()).isEqualTo(25);
        assertThat(persisted.get("title").asText()).isEqualTo(INITIAL_TITLE);

        // последующий GET подтверждает персистентность
        mockMvc.perform(get("/api/v1/program-grade-subjects/{subjectId}/topics/{id}", subjectId, topicId)
                        .header("Authorization", identityTestHelper.bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(25));
    }

    @Test
    @DisplayName("5a. С правами: отсутствующее поле не сбрасывается (partial update, отличие от PUT)")
    void withPermission_absentTarget_preservesExistingValue() throws Exception {
        patchTopic(adminToken, topicId, """
                {
                  "title": "Новое название"
                }
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Новое название"))
                .andExpect(jsonPath("$.targetLessonsCount").value(INITIAL_TARGET_LESSONS_COUNT));

        assertThat(readTargetLessonsCountFromDb()).isEqualTo(INITIAL_TARGET_LESSONS_COUNT);
        assertThat(readTitleFromDb()).isEqualTo("Новое название");
    }

    @Test
    @DisplayName("5b. С правами: явный null сбрасывает targetLessonsCount в БД")
    void withPermission_explicitNullTarget_clearsOverride() throws Exception {
        patchTopic(adminToken, topicId, """
                {
                  "targetLessonsCount": null
                }
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetLessonsCount").value(nullValue()));

        assertThat(readTargetLessonsCountFromDb()).isNull();
    }

    @Test
    @DisplayName("5c. С правами: пустой PATCH {} — no-op, версия инкрементируется, данные не меняются")
    void withPermission_emptyBody_isNoOpWithVersionBump() throws Exception {
        Integer versionBefore = readCurrentVersionFromDb();

        patchTopic(adminToken, topicId, "{}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value(INITIAL_TITLE))
                .andExpect(jsonPath("$.targetLessonsCount").value(INITIAL_TARGET_LESSONS_COUNT))
                .andExpect(jsonPath("$.currentVersion").value(versionBefore + 1));

        assertThat(readTargetLessonsCountFromDb()).isEqualTo(INITIAL_TARGET_LESSONS_COUNT);
        assertThat(readTitleFromDb()).isEqualTo(INITIAL_TITLE);
        assertThat(readCurrentVersionFromDb()).isEqualTo(versionBefore + 1);
    }

    // ── 400: с правами, тема существует, невалидное тело ──────────

    @ParameterizedTest
    @ValueSource(ints = {-50, -1, 0, 51, 100})
    @DisplayName("6. С правами + существующая тема + targetLessonsCount вне диапазона 1..50 → 400, БД не изменена")
    void withPermission_invalidTargetRange_returns400(int invalidValue) throws Exception {
        patchTopic(adminToken, topicId, """
                {
                  "targetLessonsCount": %d
                }
                """.formatted(invalidValue))
                .andExpect(status().isBadRequest());

        assertThat(readTargetLessonsCountFromDb()).isEqualTo(INITIAL_TARGET_LESSONS_COUNT);
    }

    @ParameterizedTest
    @ValueSource(strings = {"\"10\"", "5.0", "true", "[]", "{}"})
    @DisplayName("6a. С правами: targetLessonsCount не JSON-целое → 400 (без коэрции)")
    void withPermission_targetWrongType_returns400(String rawValue) throws Exception {
        patchTopic(adminToken, topicId, """
                {
                  "targetLessonsCount": %s
                }
                """.formatted(rawValue))
                .andExpect(status().isBadRequest());

        assertThat(readTargetLessonsCountFromDb()).isEqualTo(INITIAL_TARGET_LESSONS_COUNT);
    }

    @ParameterizedTest
    @ValueSource(strings = {"sortOrder", "estimatedHours"})
    @DisplayName("6d. С правами: строковое значение целочисленного поля → 400 (строгая десериализация)")
    void withPermission_stringForStrictIntegerField_returns400(String field) throws Exception {
        patchTopic(adminToken, topicId, """
                {
                  "%s": "5"
                }
                """.formatted(field))
                .andExpect(status().isBadRequest());

        assertThat(readTargetLessonsCountFromDb()).isEqualTo(INITIAL_TARGET_LESSONS_COUNT);
    }

    @Test
    @DisplayName("6b. С правами: неизвестное поле → 400, known-поля не применяются")
    void withPermission_unknownField_returns400() throws Exception {
        patchTopic(adminToken, topicId, """
                {
                  "targetLessonsCount": 25,
                  "unknownField": "x"
                }
                """)
                .andExpect(status().isBadRequest());

        assertThat(readTargetLessonsCountFromDb()).isEqualTo(INITIAL_TARGET_LESSONS_COUNT);
    }

    @Test
    @DisplayName("6c. С правами: невалидный title (пустая строка) → 400, БД не изменена")
    void withPermission_blankTitle_returns400() throws Exception {
        patchTopic(adminToken, topicId, """
                {
                  "title": "   "
                }
                """)
                .andExpect(status().isBadRequest());

        assertThat(readTitleFromDb()).isEqualTo(INITIAL_TITLE);
    }

    // ── helpers ────────────────────────────────────────────────────

    private ResultActions patchTopic(String token, Long id, String body) throws Exception {
        return mockMvc.perform(patch("/api/v1/program-grade-subjects/{subjectId}/topics/{id}", subjectId, id)
                .header("Authorization", identityTestHelper.bearer(token))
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

    private Integer readTargetLessonsCountFromDb() {
        em.flush();
        em.clear();
        return jdbcTemplate.queryForObject(
                "SELECT target_lessons_count FROM topic WHERE id = ?",
                Integer.class,
                topicId);
    }

    private String readTitleFromDb() {
        em.flush();
        em.clear();
        return jdbcTemplate.queryForObject(
                "SELECT title FROM topic WHERE id = ?",
                String.class,
                topicId);
    }

    private Integer readCurrentVersionFromDb() {
        em.flush();
        em.clear();
        return jdbcTemplate.queryForObject(
                "SELECT current_version FROM topic WHERE id = ?",
                Integer.class,
                topicId);
    }

    // ── Fixture helpers ───────────────────────────────────────────

    private String uniqueCode(String prefix) {
        return prefix + SEQ.incrementAndGet();
    }

    private Long insertEducationSystem(Long userId) {
        String code = uniqueCode("ES-TP-").toUpperCase();
        em.createNativeQuery("""
                INSERT INTO education_system (code, name, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'Topic Patch Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertProgram(Long educationSystemId, Long userId) {
        String title = "Topic Patch Program " + uniqueCode("");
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
        String code = uniqueCode("gltp");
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
        String code = uniqueCode("sttp");
        em.createNativeQuery("""
                INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
                VALUES (:code, :name, :nameKey, 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code)
                .setParameter("name", "Topic Patch Type " + code)
                .setParameter("nameKey", "key.tp.type." + code)
                .setParameter("esId", educationSystemId)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_type WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertSubject(Long subjectTypeId) {
        String name = "Topic Patch Subject " + uniqueCode("");
        em.createNativeQuery("""
                INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
                VALUES (:name, :nameKey, :typeId, 1, true, NOW(), NOW())
                """)
                .setParameter("name", name)
                .setParameter("nameKey", "key.tp.subject." + SEQ.incrementAndGet())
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
        String code = uniqueCode("t-tp-");
        em.createNativeQuery("""
                INSERT INTO topic (
                    program_grade_subject_id, code, title, sort_order, status, visibility_scope,
                    current_version, is_deleted, version, created_by, updated_by, created_at, updated_at,
                    target_lessons_count
                )
                VALUES (
                    :subjectId, :code, :title, 1, 'DRAFT', 'PRIVATE',
                    1, false, 0, :userId, :userId, NOW(), NOW(),
                    :targetLessonsCount
                )
                """)
                .setParameter("subjectId", subjectId)
                .setParameter("code", code)
                .setParameter("title", INITIAL_TITLE)
                .setParameter("userId", userId)
                .setParameter("targetLessonsCount", targetLessonsCount)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM topic WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }
}
