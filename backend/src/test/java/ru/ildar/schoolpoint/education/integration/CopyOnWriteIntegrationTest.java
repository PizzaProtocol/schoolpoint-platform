package ru.ildar.schoolpoint.education.integration;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * ADR-014 Copy-on-Write: интеграционные тесты автоматического создания Draft.
 * <p>
 * Публикованная программаReadOnly для структуры (Topics, Lessons, Activities).
 * Любая модификация автоматически создаёт Draft через EditableStructureService.
 * <p>
 * Проверяемые свойства:
 * <ul>
 *   <li>Draft создаётся автоматически при первой модификации</li>
 *   <li>Published Program никогда не изменяется</li>
 *   <li>Одновременно может существовать только один активный Draft</li>
 *   <li>Любая ошибка откатывает всю операцию целиком</li>
 * </ul>
 */
class CopyOnWriteIntegrationTest extends BaseIntegrationTest {

    private static final String ADMIN_EMAIL = "cow-cm@test.com";
    private static final String ADMIN_PASSWORD = "admin123";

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
        testUserFactory.createSystemAdmin(ADMIN_EMAIL, ADMIN_PASSWORD);
        adminToken = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);

        userId = insertUser();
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
        return "cw" + (++seq);
    }

    private String bearer() {
        return identityTestHelper.bearer(adminToken);
    }

    private Long insertUser() {
        return ((Number) em.createNativeQuery("SELECT id FROM users WHERE email = :email")
                .setParameter("email", ADMIN_EMAIL)
                .getSingleResult()).longValue();
    }

    private Long insertEducationSystem() {
        String code = "ES-" + uniqueCode().toUpperCase();
        em.createNativeQuery("""
            INSERT INTO education_system (code, name, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'CoW Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertProgram() {
        String title = "CoW Program " + uniqueCode();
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
            VALUES (:code, 'CoW Type', 'key.cow.type', 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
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
        String name = "CoW Subject " + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (:name, 'key.cow.subject', :typeId, :sort, true, NOW(), NOW())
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

    private Long insertTopicInProgram(Long targetProgramId) {
        Long targetPgsId = findPgsInProgram(targetProgramId);
        String code = "t-" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, visibility_scope, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:pgsId, :code, 'Existing Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("pgsId", targetPgsId)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM topic WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertLessonInTopic(Long topicId) {
        String code = "l-" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO lesson (topic_id, code, title, sort_order, status, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:topicId, :code, 'Existing Lesson', 1, 'DRAFT', 1, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("topicId", topicId)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM lesson WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertActivityInLesson(Long lessonId) {
        return insertActivityInLessonWithFields(lessonId, null, null);
    }

    private Long insertActivityInLessonWithFields(Long lessonId, String difficulty, Integer basePoints) {
        String code = "a-" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO activity (lesson_id, code, title, activity_type, difficulty, base_points, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:lessonId, :code, 'Existing Activity', 'TASK', :difficulty, :basePoints, 1, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("lessonId", lessonId)
                .setParameter("code", code)
                .setParameter("difficulty", difficulty)
                .setParameter("basePoints", basePoints)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM activity WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Object[] findActivityByIdDirect(Long activityId) {
        return (Object[]) em.createNativeQuery(
                "SELECT id, difficulty, base_points, title, code FROM activity WHERE id = :id")
                .setParameter("id", activityId)
                .getSingleResult();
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

    private Long findActivityInProgramByCode(Long targetProgramId, String code) {
        return ((Number) em.createNativeQuery("""
            SELECT a.id FROM activity a
            JOIN lesson l ON l.id = a.lesson_id
            JOIN topic t ON t.id = l.topic_id
            JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
            JOIN program_grade pg ON pg.id = pgs.program_grade_id
            WHERE pg.program_id = :programId AND a.code = :code AND a.is_deleted = FALSE
            """)
                .setParameter("programId", targetProgramId)
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long findPgsInProgram(Long targetProgramId) {
        return ((Number) em.createNativeQuery("""
            SELECT pgs.id FROM program_grade_subject pgs
            JOIN program_grade pg ON pg.id = pgs.program_grade_id
            WHERE pg.program_id = :programId AND pg.is_deleted = false AND pgs.is_deleted = false
            LIMIT 1
            """)
                .setParameter("programId", targetProgramId)
                .getSingleResult()).longValue();
    }

    private void publishProgram() throws Exception {
        mockMvc.perform(post("/api/v1/programs/{id}/publish", programId)
                        .header("Authorization", bearer()))
                .andExpect(status().isOk());
    }

    private long countDraftsForProgram(Long publishedProgramId) {
        return ((Number) em.createNativeQuery("""
            SELECT COUNT(*) FROM education_program
            WHERE copied_from_program_id = :programId
              AND published_version IS NULL
              AND is_deleted = FALSE
              AND is_archived = FALSE
            """)
                .setParameter("programId", publishedProgramId)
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

    private long countLessonsInProgram(Long targetProgramId) {
        return ((Number) em.createNativeQuery("""
            SELECT COUNT(*) FROM lesson l
            JOIN topic t ON t.id = l.topic_id
            JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
            JOIN program_grade pg ON pg.id = pgs.program_grade_id
            WHERE pg.program_id = :programId AND pg.is_deleted = false AND pgs.is_deleted = false
              AND t.is_deleted = false AND l.is_deleted = false
            """)
                .setParameter("programId", targetProgramId)
                .getSingleResult()).longValue();
    }

    private long countActivitiesInProgram(Long targetProgramId) {
        return ((Number) em.createNativeQuery("""
            SELECT COUNT(*) FROM activity a
            JOIN lesson l ON l.id = a.lesson_id
            JOIN topic t ON t.id = l.topic_id
            JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
            JOIN program_grade pg ON pg.id = pgs.program_grade_id
            WHERE pg.program_id = :programId AND pg.is_deleted = false AND pgs.is_deleted = false
              AND t.is_deleted = false AND l.is_deleted = false AND a.is_deleted = false
            """)
                .setParameter("programId", targetProgramId)
                .getSingleResult()).longValue();
    }

    // ── Tests ─────────────────────────────────────────────────────────

    @Nested
    class CreateTopic {

        @Test
        void createTopic_onPublishedProgram_createsDraftAutomatically() throws Exception {
            long topicsBefore = countTopicsInProgram(programId);

            mockMvc.perform(post("/api/v1/program-grade-subjects/{subjectId}/topics", pgsId)
                            .header("Authorization", bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                        "title": "New Topic in Draft",
                                        "description": "Test description",
                                        "sortOrder": 100,
                                        "estimatedHours": 2
                                    }
                                    """))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.title").value("New Topic in Draft"));

            assertEquals(1, countDraftsForProgram(programId));
            assertEquals(topicsBefore, countTopicsInProgram(programId));
        }

        @Test
        void createTopic_onPublishedProgram_publishedProgramUnchanged() throws Exception {
            long topicsBefore = countTopicsInProgram(programId);
            String titleBefore = ((String) em.createNativeQuery(
                    "SELECT title FROM education_program WHERE id = :id")
                    .setParameter("id", programId).getSingleResult());

            mockMvc.perform(post("/api/v1/program-grade-subjects/{subjectId}/topics", pgsId)
                            .header("Authorization", bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                        "title": "New Topic",
                                        "description": "Desc",
                                        "sortOrder": 100,
                                        "estimatedHours": 2
                                    }
                                    """))
                    .andExpect(status().isCreated());

            String titleAfter = ((String) em.createNativeQuery(
                    "SELECT title FROM education_program WHERE id = :id")
                    .setParameter("id", programId).getSingleResult());
            assertEquals(titleBefore, titleAfter);
            assertEquals(topicsBefore, countTopicsInProgram(programId));
        }
    }

    @Nested
    class CreateLesson {

        @Test
        void createLesson_onPublishedProgramTopic_createsDraftAutomatically() throws Exception {
            Long topicId = insertTopicInProgram(programId);
            long lessonsBefore = countLessonsInProgram(programId);

            String createResponse = mockMvc.perform(post("/api/v1/topics/{topicId}/lessons", topicId)
                            .header("Authorization", bearer()))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.title").value(nullValue()))
                    .andExpect(jsonPath("$.status").value("DRAFT"))
                    .andReturn().getResponse().getContentAsString();
            Long newLessonId = objectMapper.readTree(createResponse).path("id").asLong();

            mockMvc.perform(patch("/api/v1/topics/{topicId}/lessons/{id}", topicId, newLessonId)
                            .header("Authorization", bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"title": "New Lesson in Draft"}
                                    """))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.title").value("New Lesson in Draft"));

            assertEquals(1, countDraftsForProgram(programId));
            assertEquals(lessonsBefore, countLessonsInProgram(programId));
        }
    }

    @Nested
    class CreateActivity {

        @Test
        void createActivity_onPublishedProgramLesson_createsDraftAutomatically() throws Exception {
            Long topicId = insertTopicInProgram(programId);
            Long lessonId = insertLessonInTopic(topicId);
            long activitiesBefore = countActivitiesInProgram(programId);

            mockMvc.perform(post("/api/v1/lessons/{lessonId}/activities", lessonId)
                            .header("Authorization", bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                        "lessonId": %d,
                                        "code": "ACT-NEW-001",
                                        "title": "New Activity in Draft",
                                        "description": "Test",
                                        "activityType": "TASK",
                                        "sortOrder": 100
                                    }
                                    """.formatted(lessonId)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.title").value("New Activity in Draft"));

            assertEquals(1, countDraftsForProgram(programId));
            assertEquals(activitiesBefore, countActivitiesInProgram(programId));
        }
    }

    @Nested
    class DeleteTopic {

        @Test
        void deleteTopic_onPublishedProgram_createsDraftAutomatically() throws Exception {
            Long topicId = insertTopicInProgram(programId);
            long topicsBefore = countTopicsInProgram(programId);

            mockMvc.perform(delete("/api/v1/program-grade-subjects/{subjectId}/topics/{id}", pgsId, topicId)
                            .header("Authorization", bearer()))
                    .andExpect(status().isNoContent());

            assertEquals(1, countDraftsForProgram(programId));
            assertEquals(topicsBefore, countTopicsInProgram(programId));
        }
    }

    @Nested
    class DuplicateTopic {

        @Test
        void duplicateTopic_onPublishedProgram_createsDraftAutomatically() throws Exception {
            Long topicId = insertTopicInProgram(programId);
            long topicsBefore = countTopicsInProgram(programId);

            mockMvc.perform(post("/api/v1/program-grade-subjects/{subjectId}/topics/{id}/duplicate", pgsId, topicId)
                            .header("Authorization", bearer()))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.title").exists());

            assertEquals(1, countDraftsForProgram(programId));
            assertEquals(topicsBefore, countTopicsInProgram(programId));
        }
    }

    @Nested
    class ReorderTopics {

        @Test
        void reorderTopics_onPublishedProgram_createsDraftAutomatically() throws Exception {
            Long t1 = insertTopicInProgram(programId);
            Long t2 = insertTopicInProgram(programId);

            String r1 = mockMvc.perform(put("/api/v1/program-grade-subjects/{subjectId}/topics/{id}", pgsId, t1)
                            .header("Authorization", bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"title": "T1", "description": "d", "sortOrder": 5, "estimatedHours": 2}
                                    """))
                    .andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString();
            String r2 = mockMvc.perform(put("/api/v1/program-grade-subjects/{subjectId}/topics/{id}", pgsId, t2)
                            .header("Authorization", bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"title": "T2", "description": "d", "sortOrder": 6, "estimatedHours": 1}
                                    """))
                    .andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString();

            long draftT1 = objectMapper.readTree(r1).path("id").asLong();
            long draftT2 = objectMapper.readTree(r2).path("id").asLong();
            assertNotEquals(t1, draftT1, "PUT must resolve the published topic to its draft copy");
            assertNotEquals(t2, draftT2, "PUT must resolve the published topic to its draft copy");

            mockMvc.perform(post("/api/v1/program-grade-subjects/{subjectId}/topics/reorder", pgsId)
                            .header("Authorization", bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                        "items": [
                                            {"id": %d, "sortOrder": 2},
                                            {"id": %d, "sortOrder": 1}
                                        ]
                                    }
                                    """.formatted(draftT1, draftT2)))
                    .andExpect(status().isNoContent());

            assertEquals(1, countDraftsForProgram(programId));
        }
    }

    @Nested
    class PublishedProgramUnchanged {

        @Test
        void allOperations_publishedProgramTopicsUnchanged() throws Exception {
            Long topicId = insertTopicInProgram(programId);
            long topicsBefore = countTopicsInProgram(programId);

            mockMvc.perform(post("/api/v1/program-grade-subjects/{subjectId}/topics", pgsId)
                            .header("Authorization", bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                        "title": "Draft Topic",
                                        "description": "Test",
                                        "sortOrder": 100,
                                        "estimatedHours": 2
                                    }
                                    """))
                    .andExpect(status().isCreated());

            assertEquals(topicsBefore, countTopicsInProgram(programId));
        }

        @Test
        void allOperations_publishedProgramLessonsUnchanged() throws Exception {
            Long topicId = insertTopicInProgram(programId);
            Long lessonId = insertLessonInTopic(topicId);
            long lessonsBefore = countLessonsInProgram(programId);

            mockMvc.perform(post("/api/v1/topics/{topicId}/lessons", topicId)
                            .header("Authorization", bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                        "topicId": %d,
                                        "code": "LES-001",
                                        "title": "Draft Lesson",
                                        "description": "Test",
                                        "estimatedMinutes": 45,
                                        "sortOrder": 100
                                    }
                                    """.formatted(topicId)))
                    .andExpect(status().isCreated());

            assertEquals(lessonsBefore, countLessonsInProgram(programId));
        }

        @Test
        void allOperations_publishedProgramActivitiesUnchanged() throws Exception {
            Long topicId = insertTopicInProgram(programId);
            Long lessonId = insertLessonInTopic(topicId);
            Long activityId = insertActivityInLesson(lessonId);
            long activitiesBefore = countActivitiesInProgram(programId);

            mockMvc.perform(post("/api/v1/lessons/{lessonId}/activities", lessonId)
                            .header("Authorization", bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                        "lessonId": %d,
                                        "code": "ACT-001",
                                        "title": "Draft Activity",
                                        "description": "Test",
                                        "activityType": "TASK",
                                        "sortOrder": 100
                                    }
                                    """.formatted(lessonId)))
                    .andExpect(status().isCreated());

            assertEquals(activitiesBefore, countActivitiesInProgram(programId));
        }
    }

    @Nested
    class PatchActivityDifficultyBasePoints {

        @Test
        void patchPublishedActivity_createsDraftWithCopiedFields_thenModifyDraft() throws Exception {
            Long topicId = insertTopicInProgram(programId);
            Long lessonId = insertLessonInTopic(topicId);
            Long publishedActivityId = insertActivityInLessonWithFields(lessonId, "EASY", 10);

            Object[] publishedBefore = findActivityByIdDirect(publishedActivityId);
            assertEquals("EASY", publishedBefore[1], "Published activity should start with difficulty=EASY");
            assertEquals(10, publishedBefore[2], "Published activity should start with basePoints=10");

            mockMvc.perform(patch("/api/v1/lessons/{lessonId}/activities/{id}", lessonId, publishedActivityId)
                            .header("Authorization", bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                        "difficulty": "HARD",
                                        "basePoints": 20
                                    }
                                    """))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.difficulty").value("HARD"))
                    .andExpect(jsonPath("$.basePoints").value(20));

            long draftProgramId = findDraftProgramId();

            Object[] publishedAfter = findActivityByIdDirect(publishedActivityId);
            assertEquals("EASY", publishedAfter[1], "Published activity difficulty must NOT change after COW");
            assertEquals(10, publishedAfter[2], "Published activity basePoints must NOT change after COW");

            String activityCode = (String) publishedAfter[4];
            Long draftActivityId = findActivityInProgramByCode(draftProgramId, activityCode);
            Object[] draftAfter = findActivityByIdDirect(draftActivityId);
            assertEquals("HARD", draftAfter[1], "Draft activity should have difficulty=HARD after patch");
            assertEquals(20, draftAfter[2], "Draft activity should have basePoints=20 after patch");
        }

        @Test
        void updatePublishedActivity_createsDraftWithCopiedFields() throws Exception {
            Long topicId = insertTopicInProgram(programId);
            Long lessonId = insertLessonInTopic(topicId);
            Long publishedActivityId = insertActivityInLessonWithFields(lessonId, "EASY", 10);

            mockMvc.perform(put("/api/v1/lessons/{lessonId}/activities/{id}", lessonId, publishedActivityId)
                            .header("Authorization", bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                        "title": "Updated in Draft",
                                        "activityType": "TASK",
                                        "difficulty": "MEDIUM",
                                        "basePoints": 15
                                    }
                                    """))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.difficulty").value("MEDIUM"))
                    .andExpect(jsonPath("$.basePoints").value(15));

            Object[] publishedAfter = findActivityByIdDirect(publishedActivityId);
            assertEquals("EASY", publishedAfter[1], "Published activity difficulty must NOT change after COW");
            assertEquals(10, publishedAfter[2], "Published activity basePoints must NOT change after COW");

            long draftProgramId = findDraftProgramId();
            String activityCode = (String) publishedAfter[4];
            Long draftActivityId = findActivityInProgramByCode(draftProgramId, activityCode);
            Object[] draftAfter = findActivityByIdDirect(draftActivityId);
            assertEquals("MEDIUM", draftAfter[1], "Draft activity should have difficulty=MEDIUM after update");
            assertEquals(15, draftAfter[2], "Draft activity should have basePoints=15 after update");
        }
    }
}
