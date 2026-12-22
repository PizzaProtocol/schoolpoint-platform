package ru.ildar.schoolpoint.education.integration;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectResponse;
import ru.ildar.schoolpoint.education.application.service.ProgramGradeSubjectService;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@TestPropertySource(properties = {
        "spring.main.allow-bean-definition-overriding=true",
        "spring.jpa.properties.hibernate.generate_statistics=true",
        "media.deletion.worker.poll-interval-ms=3600000",
        "outbox.load-control.base-poll-interval-ms=3600000"
})
class ProgramGradeSubjectCrudIntegrationTest extends BaseIntegrationTest {

    private static final String ADMIN_EMAIL = "pgs-admin@test.com";
    private static final String ADMIN_PASSWORD = "admin123";
    private static final String TEACHER_EMAIL = "pgs-teacher@test.com";
    private static final String TEACHER_PASSWORD = "teacher123";

    private String adminToken;
    private String teacherToken;

    private Long programId;
    private Long programGradeId;
    private Long gradeLevelId;
    private Long subjectTypeId;

    private long seq = 0;

    @PersistenceContext
    private EntityManager em;

    @Autowired
    private ProgramGradeSubjectService programGradeSubjectService;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createAdministrator(ADMIN_EMAIL, ADMIN_PASSWORD);
        testUserFactory.createTeacher(TEACHER_EMAIL, TEACHER_PASSWORD);
        adminToken = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);
        teacherToken = identityTestHelper.loginAndGetToken(TEACHER_EMAIL, TEACHER_PASSWORD);

        Long userId = insertUser();
        Long educationSystemId = insertEducationSystem(userId);
        programId = insertProgram(educationSystemId, userId);
        gradeLevelId = insertGradeLevel(educationSystemId, userId);
        programGradeId = insertProgramGrade(programId, gradeLevelId, userId);
        subjectTypeId = insertSubjectType(educationSystemId, userId);
    }

    // ── Fixtures ──────────────────────────────────────────────────────

    private String uniqueCode() {
        return "pgs-" + (++seq);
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
            VALUES (:code, 'PGS Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("code", code)
            .setParameter("userId", userId)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
            .setParameter("code", code)
            .getSingleResult()).longValue();
    }

    private Long insertProgram(Long educationSystemId, Long userId) {
        String title = "PGS Test Program " + uniqueCode();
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
        String code = "pt" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'PGS Type', 'key.pgs.type', 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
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
        String name = "PGS Subject " + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (:name, 'key.pgs.subject', :typeId, :sort, true, NOW(), NOW())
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

    private Long insertTopic(Long pgsId, Long userId, boolean isDeleted, Integer targetLessonsCount) {
        String code = "t-" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, visibility_scope,
                               current_version, is_deleted, version, created_by, updated_by, created_at, updated_at,
                               target_lessons_count)
            VALUES (:pgsId, :code, :title, 1, 'DRAFT', 'PRIVATE',
                    1, :isDeleted, 0, :userId, :userId, NOW(), NOW(),
                    :targetLessonsCount)
            """)
            .setParameter("pgsId", pgsId)
            .setParameter("code", code)
            .setParameter("title", "Topic " + code)
            .setParameter("isDeleted", isDeleted)
            .setParameter("userId", userId)
            .setParameter("targetLessonsCount", targetLessonsCount)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM topic WHERE code = :code")
            .setParameter("code", code)
            .getSingleResult()).longValue();
    }

    private Long insertLesson(Long topicId, Long userId, boolean isDeleted, int sortOrder) {
        String code = "l-" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO lesson (topic_id, code, title, sort_order, status, current_version, is_deleted,
                                version, created_by, updated_by, created_at, updated_at)
            VALUES (:topicId, :code, 'Lesson', :sortOrder, 'DRAFT', 1, :isDeleted,
                    0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("topicId", topicId)
            .setParameter("code", code)
            .setParameter("sortOrder", sortOrder)
            .setParameter("isDeleted", isDeleted)
            .setParameter("userId", userId)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM lesson WHERE code = :code")
            .setParameter("code", code)
            .getSingleResult()).longValue();
    }

    private void setDefaultLessonsPerTopic(Long userId, int value) {
        em.createNativeQuery("UPDATE users SET default_lessons_per_topic = :value WHERE id = :id")
            .setParameter("value", value)
            .setParameter("id", userId)
            .executeUpdate();
    }

    /**
     * Сеет стандартную фикстуру для проверки агрегатов уроков:
     * <ul>
     *   <li>topicDefault (target=null) → planned = user default (7), 2 actual урока</li>
     *   <li>topicOverride (target=10) → planned = 10, 1 actual урок</li>
     *   <li>deletedTopic (isDeleted=true) → исключён, его урок не считается</li>
     *   <li>один удалённый урок в topicDefault → исключён из actual</li>
     * </ul>
     * Ожидаемый результат: lessonsActualTotal = 3, lessonsPlannedTotal = 17.
     */
    private Long seedThreeTopicsWithLessons(Long pgsId, Long userId) {
        setDefaultLessonsPerTopic(userId, 7);

        Long topicDefault = insertTopic(pgsId, userId, false, null);       // planned = user default 7
        Long topicOverride = insertTopic(pgsId, userId, false, 10);        // planned = override 10
        Long deletedTopic = insertTopic(pgsId, userId, true, 20);          // excluded (isDeleted=true)

        insertLesson(topicDefault, userId, false, 1);
        insertLesson(topicDefault, userId, false, 2);
        insertLesson(topicDefault, userId, true, 3);                       // deleted lesson excluded
        insertLesson(topicOverride, userId, false, 1);
        insertLesson(deletedTopic, userId, false, 1);                      // deleted topic excluded

        em.flush();
        em.clear();

        return pgsId;
    }

    private Long createSubjectViaApi(Long subjectId, Integer sortOrder, Boolean active) throws Exception {
        String json = """
                {
                    "programGradeId": %d,
                    "subjectId": %d,
                    "sortOrder": %s,
                    "active": %s
                }
                """.formatted(programGradeId, subjectId,
                sortOrder == null ? "null" : sortOrder,
                active == null ? "null" : active);
        String response = mockMvc.perform(post("/api/v1/program-grade-subjects")
                .header("Authorization", bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json))
            .andExpect(status().isCreated())
            .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("id").asLong();
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }

    private int countRows(String table, String filter) {
        return ((Number) em.createNativeQuery(
                "SELECT COUNT(*) FROM " + table + " WHERE " + filter)
                .getSingleResult()).intValue();
    }

    // ── Create ─────────────────────────────────────────────────────────

    @Test
    void create_returns201() throws Exception {
        Long subjectId = insertSubject();

        Long pgsId = createSubjectViaApi(subjectId, 5, true);

        assertNotNull(pgsId);
    }

    @Test
    void create_withoutSortOrderAndActive_usesDefaults() throws Exception {
        Long subjectId = insertSubject();

        String response = mockMvc.perform(post("/api/v1/program-grade-subjects")
                .header("Authorization", bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {
                            "programGradeId": %d,
                            "subjectId": %d
                        }
                        """.formatted(programGradeId, subjectId)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.active").value(true))
            .andExpect(jsonPath("$.sortOrder").value(1))
            .andExpect(jsonPath("$.programId").value(programId))
            .andExpect(jsonPath("$.gradeLevelId").value(gradeLevelId))
            .andExpect(jsonPath("$.lessonsActualTotal").value(0))
            .andExpect(jsonPath("$.lessonsPlannedTotal").value(0))
            .andReturn().getResponse().getContentAsString();

        assertNotNull(objectMapper.readTree(response).get("id").asLong());
    }

    @Test
    void create_duplicate_returns409() throws Exception {
        Long subjectId = insertSubject();
        createSubjectViaApi(subjectId, 1, true);

        mockMvc.perform(post("/api/v1/program-grade-subjects")
                .header("Authorization", bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {
                            "programGradeId": %d,
                            "subjectId": %d,
                            "sortOrder": 2
                        }
                        """.formatted(programGradeId, subjectId)))
            .andExpect(status().isConflict());
    }

    @Test
    void create_missingProgramGrade_returns404() throws Exception {
        Long subjectId = insertSubject();

        mockMvc.perform(post("/api/v1/program-grade-subjects")
                .header("Authorization", bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {
                            "programGradeId": 999999,
                            "subjectId": %d
                        }
                        """.formatted(subjectId)))
            .andExpect(status().isNotFound());
    }

    @Test
    void create_missingSubject_returns404() throws Exception {
        mockMvc.perform(post("/api/v1/program-grade-subjects")
                .header("Authorization", bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {
                            "programGradeId": %d,
                            "subjectId": 999999
                        }
                        """.formatted(programGradeId)))
            .andExpect(status().isNotFound());
    }

    @Test
    void create_inactive_subjectStaysInactive() throws Exception {
        Long subjectId = insertSubject();

        Long pgsId = createSubjectViaApi(subjectId, 1, false);

        String response = mockMvc.perform(get("/api/v1/program-grade-subjects/{id}", pgsId)
                .header("Authorization", bearer(adminToken)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active").value(false))
            .andReturn().getResponse().getContentAsString();

        assertFalse(objectMapper.readTree(response).get("active").asBoolean());
    }

    // ── Read ───────────────────────────────────────────────────────────

    @Test
    void getById_returns200() throws Exception {
        Long subjectId = insertSubject();
        Long pgsId = createSubjectViaApi(subjectId, 3, true);

        mockMvc.perform(get("/api/v1/program-grade-subjects/{id}", pgsId)
                .header("Authorization", bearer(adminToken)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(pgsId))
            .andExpect(jsonPath("$.subjectId").value(subjectId))
            .andExpect(jsonPath("$.programGradeId").value(programGradeId))
            .andExpect(jsonPath("$.sortOrder").value(3))
            .andExpect(jsonPath("$.lessonsActualTotal").value(0))
            .andExpect(jsonPath("$.lessonsPlannedTotal").value(0));
    }

    @Test
    void getSubjects_unauthenticatedRequest_returns401() throws Exception {
        mockMvc.perform(get("/api/v1/programs/{programId}/subjects", programId))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void getSubjects_activeProgramWithoutSubjects_returnsOkAndEmptyArray() throws Exception {
        mockMvc.perform(get("/api/v1/programs/{programId}/subjects", programId)
                .header("Authorization", bearer(adminToken)))
            .andExpect(status().isOk())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
            .andExpect(content().string("[]"));
    }

    @Test
    void getSubjects_returnsRealLessonAggregatesForCurrentUser() throws Exception {
        Long userId = insertUser();
        Long subjectId = insertSubject();
        Long pgsId = createSubjectViaApi(subjectId, 3, true);

        seedThreeTopicsWithLessons(pgsId, userId);

        mockMvc.perform(get("/api/v1/programs/{programId}/subjects", programId)
                .header("Authorization", bearer(adminToken)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].id").value(pgsId))
            .andExpect(jsonPath("$[0].programId").value(programId))
            .andExpect(jsonPath("$[0].lessonsActualTotal").value(3))
            .andExpect(jsonPath("$[0].lessonsPlannedTotal").value(17));
    }

    @Test
    void getById_returnsRealLessonAggregatesForCurrentUser() throws Exception {
        Long userId = insertUser();
        Long subjectId = insertSubject();
        Long pgsId = createSubjectViaApi(subjectId, 3, true);

        seedThreeTopicsWithLessons(pgsId, userId);

        // Expected: actual = 2 (topicDefault) + 1 (topicOverride) = 3
        //           planned = 7 (topicDefault, user default) + 10 (topicOverride override) = 17
        mockMvc.perform(get("/api/v1/program-grade-subjects/{id}", pgsId)
                .header("Authorization", bearer(adminToken)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(pgsId))
            .andExpect(jsonPath("$.lessonsActualTotal").value(3))
            .andExpect(jsonPath("$.lessonsPlannedTotal").value(17));
    }

    @Test
    void search_enrichesAggregatesWithoutNPlusOne() throws Exception {
        Long userId = insertUser();
        setDefaultLessonsPerTopic(userId, 6);

        // Scenario 1 (1 предмет): 1 предмет с 2 темами и уроками.
        Long subject1 = insertSubject();
        Long pgs1 = createSubjectViaApi(subject1, 1, true);
        Long topic1Default = insertTopic(pgs1, userId, false, null);
        Long topic1Override = insertTopic(pgs1, userId, false, 4);
        insertLesson(topic1Default, userId, false, 1);
        insertLesson(topic1Default, userId, false, 2);
        insertLesson(topic1Override, userId, false, 1);
        em.flush();
        em.clear();

        Statistics statistics = em.getEntityManagerFactory()
                .unwrap(SessionFactory.class)
                .getStatistics();

        statistics.clear();
        Page<ProgramGradeSubjectResponse> pageOne = programGradeSubjectService.search(
                programId, programGradeId, null, null, null, PageRequest.of(0, 20), userId);
        long statementsOne = statistics.getPrepareStatementCount();

        assertEquals(1, pageOne.getContent().size());
        assertEquals(3, pageOne.getContent().get(0).getLessonsActualTotal());
        assertEquals(10, pageOne.getContent().get(0).getLessonsPlannedTotal());

        // Scenario 2 (5 предметов): добавляем ещё 4 предмета (итого 5), каждый с теми же
        // темами и уроками. Число prepared statements не должно расти пропорционально
        // числу предметов — пакетная загрузка тем и счётчиков уроков выполняется один раз.
        for (int i = 2; i <= 5; i++) {
            Long subjectId = insertSubject();
            Long pgsId = createSubjectViaApi(subjectId, i, true);
            Long topicDefault = insertTopic(pgsId, userId, false, null);
            Long topicOverride = insertTopic(pgsId, userId, false, 4);
            insertLesson(topicDefault, userId, false, 1);
            insertLesson(topicDefault, userId, false, 2);
            insertLesson(topicOverride, userId, false, 1);
        }
        em.flush();
        em.clear();

        statistics.clear();
        Page<ProgramGradeSubjectResponse> pageFive = programGradeSubjectService.search(
                programId, programGradeId, null, null, null, PageRequest.of(0, 20), userId);
        long statementsFive = statistics.getPrepareStatementCount();

        assertEquals(5, pageFive.getContent().size());
        for (ProgramGradeSubjectResponse response : pageFive.getContent()) {
            assertEquals(3, response.getLessonsActualTotal());
            assertEquals(10, response.getLessonsPlannedTotal());
        }

        // Бюджет запросов не должен расти с числом предметов.
        // Ожидается фиксированный набор: count пагинации + select страницы +
        // резолв пользователя + 1 запрос тем + 1 запрос счётчиков уроков.
        assertThat(statementsFive)
                .as("search must batch-load aggregates: statement count for 5 subjects must not exceed that for 1 subject")
                .isLessThanOrEqualTo(statementsOne);
    }

    @Test
    void getById_missing_returns404() throws Exception {
        mockMvc.perform(get("/api/v1/program-grade-subjects/{id}", 999999)
                .header("Authorization", bearer(adminToken)))
            .andExpect(status().isNotFound());
    }

    @Test
    void search_returnsPagedResults() throws Exception {
        Long s1 = insertSubject();
        Long s2 = insertSubject();
        Long s3 = insertSubject();
        createSubjectViaApi(s1, 1, true);
        createSubjectViaApi(s2, 2, true);
        createSubjectViaApi(s3, 3, false);

        String response = mockMvc.perform(get("/api/v1/program-grade-subjects")
                .header("Authorization", bearer(adminToken))
                .param("size", "2")
                .param("page", "0"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalElements").value(3))
            .andExpect(jsonPath("$.content.length()").value(2))
            .andReturn().getResponse().getContentAsString();

        JsonNode node = objectMapper.readTree(response);
        assertEquals(3, node.get("totalElements").asLong());
        assertEquals(2, node.get("content").size());
    }

    @Test
    void search_filtersByProgramGradeAndActive() throws Exception {
        Long s1 = insertSubject();
        Long s2 = insertSubject();
        createSubjectViaApi(s1, 1, true);
        createSubjectViaApi(s2, 2, false);

        String response = mockMvc.perform(get("/api/v1/program-grade-subjects")
                .header("Authorization", bearer(adminToken))
                .param("programGradeId", String.valueOf(programGradeId))
                .param("isActive", "true"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalElements").value(1))
            .andReturn().getResponse().getContentAsString();

        JsonNode node = objectMapper.readTree(response);
        assertEquals(s1, node.get("content").get(0).get("subjectId").asLong());
    }

    @Test
    void search_filtersBySubjectId() throws Exception {
        Long s1 = insertSubject();
        Long s2 = insertSubject();
        createSubjectViaApi(s1, 1, true);
        createSubjectViaApi(s2, 2, true);

        mockMvc.perform(get("/api/v1/program-grade-subjects")
                .header("Authorization", bearer(adminToken))
                .param("subjectId", String.valueOf(s1)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.content[0].subjectId").value(s1));
    }

    // ── Update ─────────────────────────────────────────────────────────

    @Test
    void update_changesSortOrderAndActive() throws Exception {
        Long subjectId = insertSubject();
        Long pgsId = createSubjectViaApi(subjectId, 1, true);

        mockMvc.perform(put("/api/v1/program-grade-subjects/{id}", pgsId)
                .header("Authorization", bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {
                            "sortOrder": 7,
                            "active": false
                        }
                        """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.sortOrder").value(7))
            .andExpect(jsonPath("$.active").value(false));
    }

    @Test
    void update_returnsRealLessonAggregatesForCurrentUser() throws Exception {
        Long userId = insertUser();
        setDefaultLessonsPerTopic(userId, 6);
        Long subjectId = insertSubject();
        Long pgsId = createSubjectViaApi(subjectId, 1, true);

        Long topicDefault = insertTopic(pgsId, userId, false, null);       // planned = user default 6
        Long topicOverride = insertTopic(pgsId, userId, false, 9);         // planned = override 9
        Long deletedTopic = insertTopic(pgsId, userId, true, 30);          // excluded

        insertLesson(topicDefault, userId, false, 1);
        insertLesson(topicDefault, userId, false, 2);
        insertLesson(topicDefault, userId, true, 3);                       // deleted lesson excluded
        insertLesson(topicOverride, userId, false, 1);
        insertLesson(deletedTopic, userId, false, 1);                      // deleted topic excluded

        em.flush();
        em.clear();

        mockMvc.perform(put("/api/v1/program-grade-subjects/{id}", pgsId)
                .header("Authorization", bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {
                            "sortOrder": 4,
                            "active": true
                        }
                        """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(pgsId))
            .andExpect(jsonPath("$.sortOrder").value(4))
            .andExpect(jsonPath("$.lessonsActualTotal").value(3))
            .andExpect(jsonPath("$.lessonsPlannedTotal").value(15));
    }

    @Test
    void update_missing_returns404() throws Exception {
        mockMvc.perform(put("/api/v1/program-grade-subjects/{id}", 999999)
                .header("Authorization", bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {
                            "sortOrder": 1
                        }
                        """))
            .andExpect(status().isNotFound());
    }

    // ── Delete ─────────────────────────────────────────────────────────

    @Test
    void delete_softDeletesSubjectWithoutTopics() throws Exception {
        Long subjectId = insertSubject();
        Long pgsId = createSubjectViaApi(subjectId, 1, true);

        mockMvc.perform(delete("/api/v1/program-grade-subjects/{id}", pgsId)
                .header("Authorization", bearer(adminToken)))
            .andExpect(status().isNoContent());

        assertEquals(0, countRows("program_grade_subject",
                "id = " + pgsId + " AND is_deleted = false"));
    }

    @Test
    void delete_subjectWithContent_returns409() throws Exception {
        Long subjectId = insertSubject();
        Long pgsId = createSubjectViaApi(subjectId, 1, true);

        em.createNativeQuery("""
            INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, visibility_scope, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:pgsId, :code, 'Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, 1, 1, NOW(), NOW())
            """)
            .setParameter("pgsId", pgsId)
            .setParameter("code", "t" + uniqueCode())
            .executeUpdate();
        em.flush();

        mockMvc.perform(delete("/api/v1/program-grade-subjects/{id}", pgsId)
                .header("Authorization", bearer(adminToken)))
            .andExpect(status().isConflict());

        assertEquals(1, countRows("program_grade_subject",
                "id = " + pgsId + " AND is_deleted = false"));
    }

    @Test
    void delete_missing_returns404() throws Exception {
        mockMvc.perform(delete("/api/v1/program-grade-subjects/{id}", 999999)
                .header("Authorization", bearer(adminToken)))
            .andExpect(status().isNotFound());
    }

    // ── Security ───────────────────────────────────────────────────────

    @Test
    void unauthenticatedRequest_returns401() throws Exception {
        mockMvc.perform(get("/api/v1/program-grade-subjects"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void teacherWithoutPermission_returns403() throws Exception {
        Long subjectId = insertSubject();

        mockMvc.perform(post("/api/v1/program-grade-subjects")
                .header("Authorization", bearer(teacherToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {
                            "programGradeId": %d,
                            "subjectId": %d
                        }
                        """.formatted(programGradeId, subjectId)))
            .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/program-grade-subjects")
                .header("Authorization", bearer(teacherToken)))
            .andExpect(status().isForbidden());
    }

    @Test
    void getById_unauthenticated_returns401() throws Exception {
        Long subjectId = insertSubject();
        Long pgsId = createSubjectViaApi(subjectId, 1, true);

        mockMvc.perform(get("/api/v1/program-grade-subjects/{id}", pgsId))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void getById_teacherWithoutPermission_returns403() throws Exception {
        Long subjectId = insertSubject();
        Long pgsId = createSubjectViaApi(subjectId, 1, true);

        mockMvc.perform(get("/api/v1/program-grade-subjects/{id}", pgsId)
                .header("Authorization", bearer(teacherToken)))
            .andExpect(status().isForbidden());
    }

    @Test
    void getById_afterDelete_returns404() throws Exception {
        Long subjectId = insertSubject();
        Long pgsId = createSubjectViaApi(subjectId, 1, true);

        mockMvc.perform(delete("/api/v1/program-grade-subjects/{id}", pgsId)
                .header("Authorization", bearer(adminToken)))
            .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/v1/program-grade-subjects/{id}", pgsId)
                .header("Authorization", bearer(adminToken)))
            .andExpect(status().isNotFound());
    }

    @Test
    void create_allowsSameSubjectInAnotherGrade() throws Exception {
        Long subjectId = insertSubject();
        createSubjectViaApi(subjectId, 1, true);

        Long otherGradeLevelId = insertGradeLevel(
                ((Number) em.createNativeQuery(
                        "SELECT education_system_id FROM education_program WHERE id = :id")
                        .setParameter("id", programId).getSingleResult()).longValue(),
                ((Number) em.createNativeQuery(
                        "SELECT created_by FROM program_grade WHERE id = :id")
                        .setParameter("id", programGradeId).getSingleResult()).longValue());
        Long otherProgramGradeId = insertProgramGrade(programId, otherGradeLevelId,
                ((Number) em.createNativeQuery(
                        "SELECT created_by FROM program_grade WHERE id = :id")
                        .setParameter("id", programGradeId).getSingleResult()).longValue());

        mockMvc.perform(post("/api/v1/program-grade-subjects")
                .header("Authorization", bearer(adminToken))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {
                            "programGradeId": %d,
                            "subjectId": %d
                        }
                        """.formatted(otherProgramGradeId, subjectId)))
            .andExpect(status().isCreated());
    }
}
