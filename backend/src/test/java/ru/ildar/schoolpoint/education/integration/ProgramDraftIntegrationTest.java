package ru.ildar.schoolpoint.education.integration;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * ADR-014 Copy-on-Write: опубликованная программа ReadOnly для структуры,
 * изменения выполняются в черновике, созданном через
 * {@code POST /api/v1/programs/{id}/draft}.
 */
class ProgramDraftIntegrationTest extends BaseIntegrationTest {

    private static final String ADMIN_EMAIL = "draft-admin@test.com";
    private static final String ADMIN_PASSWORD = "admin123";
    private static final String TEACHER_EMAIL = "draft-teacher@test.com";
    private static final String TEACHER_PASSWORD = "teacher123";

    private String adminToken;
    private String teacherToken;

    private Long userId;
    private Long educationSystemId;
    private Long programId;
    private Long programGradeId;
    private Long gradeLevelId;
    private Long subjectTypeId;
    private Long subjectId;

    private long seq = 0;

    @PersistenceContext
    private EntityManager em;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createAdministrator(ADMIN_EMAIL, ADMIN_PASSWORD);
        testUserFactory.createTeacher(TEACHER_EMAIL, TEACHER_PASSWORD);
        adminToken = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);
        teacherToken = identityTestHelper.loginAndGetToken(TEACHER_EMAIL, TEACHER_PASSWORD);

        userId = insertUser();
        educationSystemId = insertEducationSystem(userId);
        programId = insertProgram(educationSystemId, userId);
        gradeLevelId = insertGradeLevel(educationSystemId, userId);
        programGradeId = insertProgramGrade(programId, gradeLevelId, userId);
        subjectTypeId = insertSubjectType(educationSystemId, userId);
        subjectId = insertSubject();
        insertProgramGradeSubject(programGradeId, subjectId);
    }

    // ── Fixtures ──────────────────────────────────────────────────────

    private String uniqueCode() {
        return "draft-" + (++seq);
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
            VALUES (:code, 'Draft Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    private Long insertProgram(Long educationSystemId, Long userId) {
        String title = "Draft Test Program " + uniqueCode();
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
            VALUES (:code, 'Draft Type', 'key.draft.type', 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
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
        String name = "Draft Subject " + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (:name, 'key.draft.subject', :typeId, :sort, true, NOW(), NOW())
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
        return subjectPgsId(programGradeId, subjectId);
    }

    private Long subjectPgsId(Long programGradeId, Long subjectId) {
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
            VALUES (:pgsId, :code, 'Draft Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, :userId, :userId, NOW(), NOW())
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
            INSERT INTO lesson (topic_id, code, title, sort_order, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:topicId, :code, 'Draft Lesson', 1, 1, false, 0, :userId, :userId, NOW(), NOW())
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
            VALUES (:lessonId, :code, 'Draft Activity', 'TASK', 1, false, 0, :userId, :userId, NOW(), NOW())
            """)
                .setParameter("lessonId", lessonId)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM activity WHERE code = :code")
                .setParameter("code", code)
                .getSingleResult()).longValue();
    }

    /** Доводит программу до published: класс + предмет обязательны (validatePublishChildren). */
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

    private int countInTree(String childTable, String joinPath, Long programId) {
        String sql;
        switch (childTable) {
            case "topic" -> sql = """
                    SELECT COUNT(*) FROM topic WHERE program_grade_subject_id IN (
                        SELECT pgs.id FROM program_grade_subject pgs
                        JOIN program_grade pg ON pg.id = pgs.program_grade_id
                        WHERE pg.program_id = :programId AND pg.is_deleted = false AND pgs.is_deleted = false)
                    """;
            case "lesson" -> sql = """
                    SELECT COUNT(*) FROM lesson WHERE topic_id IN (
                        SELECT t.id FROM topic t
                        JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
                        JOIN program_grade pg ON pg.id = pgs.program_grade_id
                        WHERE pg.program_id = :programId AND pg.is_deleted = false
                          AND pgs.is_deleted = false AND t.is_deleted = false)
                    """;
            default -> sql = """
                    SELECT COUNT(*) FROM activity WHERE lesson_id IN (
                        SELECT l.id FROM lesson l
                        JOIN topic t ON t.id = l.topic_id
                        JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
                        JOIN program_grade pg ON pg.id = pgs.program_grade_id
                        WHERE pg.program_id = :programId AND pg.is_deleted = false
                          AND pgs.is_deleted = false AND t.is_deleted = false AND l.is_deleted = false)
                    """;
        }
        return ((Number) em.createNativeQuery(sql)
                .setParameter("programId", programId)
                .getSingleResult()).intValue();
    }

    // ── Draft creation ─────────────────────────────────────────────────

    @Test
    void createDraft_fromPublishedProgram_returns201WithCopiedFrom() throws Exception {
        publishProgram(programId);

        JsonNode draft = createDraft(programId);

        assertNotEquals(programId, draft.get("id").asLong());
        assertEquals(programId, draft.get("copiedFromProgramId").asLong());
        assertEquals("DRAFT", draft.get("status").asText());
        assertEquals(1, draft.get("currentVersion").asInt());
    }

    @Test
    void createDraft_fromUnpublishedProgram_returns409() throws Exception {
        mockMvc.perform(post("/api/v1/programs/{id}/draft", programId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PROGRAM_NOT_PUBLISHED"));
    }

    @Test
    void createDraft_missingProgram_returns404() throws Exception {
        mockMvc.perform(post("/api/v1/programs/{id}/draft", 999999)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isNotFound());
    }

    @Test
    void createDraft_teacherWithoutPermission_returns403() throws Exception {
        publishProgram(programId);

        mockMvc.perform(post("/api/v1/programs/{id}/draft", programId)
                        .header("Authorization", bearer(teacherToken)))
                .andExpect(status().isForbidden());
    }

    @Test
    void createDraft_sourceProgramStaysPublished() throws Exception {
        publishProgram(programId);
        createDraft(programId);

        mockMvc.perform(get("/api/v1/programs/{id}", programId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISHED"));
    }

    // ── Deep copy of the tree ──────────────────────────────────────────

    @Test
    void createDraft_copiesFullStructureWithNewIds() throws Exception {
        Long pgsId = subjectPgsId(programGradeId, subjectId);
        Long topicId = insertTopic(pgsId);
        Long lessonId = insertLesson(topicId);
        Long activityId = insertActivity(lessonId);

        publishProgram(programId);
        JsonNode draft = createDraft(programId);
        Long draftId = draft.get("id").asLong();

        assertEquals(1, countInTree("topic", null, draftId));
        assertEquals(1, countInTree("lesson", null, draftId));
        assertEquals(1, countInTree("activity", null, draftId));

        JsonNode draftTopic = objectMapper.readTree(mockMvc.perform(
                        get("/api/v1/programs/{id}/structure", draftId)
                                .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertTrue(draftTopic.isObject());

        Long copiedTopicId = ((Number) em.createNativeQuery("""
                SELECT t.id FROM topic t
                JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
                JOIN program_grade pg ON pg.id = pgs.program_grade_id
                WHERE pg.program_id = :draftId AND pg.is_deleted = false AND t.is_deleted = false
                """).setParameter("draftId", draftId).getSingleResult()).longValue();
        assertNotEquals(topicId, copiedTopicId);

        Long copiedLessonId = ((Number) em.createNativeQuery("""
                SELECT l.id FROM lesson l
                JOIN topic t ON t.id = l.topic_id
                JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
                JOIN program_grade pg ON pg.id = pgs.program_grade_id
                WHERE pg.program_id = :draftId AND pg.is_deleted = false AND l.is_deleted = false
                """).setParameter("draftId", draftId).getSingleResult()).longValue();
        assertNotEquals(lessonId, copiedLessonId);

        Long copiedActivityId = ((Number) em.createNativeQuery("""
                SELECT a.id FROM activity a
                JOIN lesson l ON l.id = a.lesson_id
                JOIN topic t ON t.id = l.topic_id
                JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
                JOIN program_grade pg ON pg.id = pgs.program_grade_id
                WHERE pg.program_id = :draftId AND pg.is_deleted = false AND a.is_deleted = false
                """).setParameter("draftId", draftId).getSingleResult()).longValue();
        assertNotEquals(activityId, copiedActivityId);

        assertNull(em.createNativeQuery(
                        "SELECT published_version FROM education_program WHERE id = :draftId")
                .setParameter("draftId", draftId)
                .getSingleResult());
    }

    @Test
    void createDraft_copiesStructureWithoutContent() throws Exception {
        publishProgram(programId);

        JsonNode draft = createDraft(programId);
        Long draftId = draft.get("id").asLong();

        mockMvc.perform(get("/api/v1/programs/{id}/structure", draftId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.grades.length()").value(1));

        assertEquals(0, countInTree("topic", null, draftId));
        assertEquals(0, countInTree("lesson", null, draftId));
        assertEquals(0, countInTree("activity", null, draftId));
    }

    // ── ReadOnly policy ────────────────────────────────────────────────

    @Test
    void publishedProgram_addGrade_returns409() throws Exception {
        publishProgram(programId);

        mockMvc.perform(post("/api/v1/programs/{id}/grades", programId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"gradeLevelId\": " + gradeLevelId + "}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PROGRAM_STRUCTURE_READ_ONLY"));
    }

    @Test
    void publishedProgram_addSubjectToGrade_returns409() throws Exception {
        publishProgram(programId);

        Long otherSubjectId = insertSubject();
        mockMvc.perform(post("/api/v1/programs/{id}/grades/{gradeLevelId}/subjects", programId, gradeLevelId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"subjectId\": " + otherSubjectId + "}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PROGRAM_STRUCTURE_READ_ONLY"));
    }

    @Test
    void publishedProgram_metadataUpdate_isAllowed() throws Exception {
        publishProgram(programId);

        mockMvc.perform(put("/api/v1/programs/{id}", programId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                    "title": "Published Program Renamed"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Published Program Renamed"))
                .andExpect(jsonPath("$.status").value("PUBLISHED"));
    }

    @Test
    void draft_acceptsStructuralEdits() throws Exception {
        publishProgram(programId);
        JsonNode draft = createDraft(programId);
        Long draftId = draft.get("id").asLong();

        Long extraGradeLevelId = insertGradeLevel(educationSystemId, userId);
        mockMvc.perform(post("/api/v1/programs/{id}/grades", draftId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"gradeLevelId\": " + extraGradeLevelId + "}"))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/v1/programs/{id}/structure", draftId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.grades.length()").value(2));
    }

    /**
     * ADR-014 regression: когда active draft уже существует,
     * добавление предмета через published program должно работать
     * с существующим draft, а не создавать новый.
     *
     * Given: published Program + existing active draft
     * When:  Administrator adds a subject via POST /programs/{publishedId}/grades/{gradeLevelId}/subjects
     * Then:  subject added to existing draft, no new draft created, published program unchanged
     */
    @Test
    void addSubjectToGrade_whenDraftAlreadyExists_usesExistingDraft() throws Exception {
        publishProgram(programId);
        JsonNode draft = createDraft(programId);
        Long draftId = draft.get("id").asLong();

        Long secondSubjectId = insertSubject();

        mockMvc.perform(post("/api/v1/programs/{id}/grades/{gradeLevelId}/subjects", programId, gradeLevelId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"subjectId\": " + secondSubjectId + "}"))
                .andExpect(status().isCreated());

        long draftCount = (long) em.createNativeQuery(
                        "SELECT COUNT(*) FROM education_program WHERE copied_from_program_id = :programId AND is_deleted = false")
                .setParameter("programId", programId)
                .getSingleResult();
        assertEquals(1, draftCount, "Only one draft should exist");

        long subjectInDraft = ((Number) em.createNativeQuery(
                        "SELECT COUNT(*) FROM program_grade_subject pgs " +
                        "JOIN program_grade pg ON pg.id = pgs.program_grade_id " +
                        "WHERE pg.program_id = :draftId AND pgs.subject_id = :subjectId AND pgs.is_deleted = false")
                .setParameter("draftId", draftId)
                .setParameter("subjectId", secondSubjectId)
                .getSingleResult()).longValue();
        assertEquals(1, subjectInDraft, "Subject should be added to the existing draft");

        long subjectInPublished = ((Number) em.createNativeQuery(
                        "SELECT COUNT(*) FROM program_grade_subject pgs " +
                        "JOIN program_grade pg ON pg.id = pgs.program_grade_id " +
                        "WHERE pg.program_id = :programId AND pgs.subject_id = :subjectId AND pgs.is_deleted = false")
                .setParameter("programId", programId)
                .setParameter("subjectId", secondSubjectId)
                .getSingleResult()).longValue();
        assertEquals(0, subjectInPublished, "Published program should not be modified");
    }

    // ── Publish lineage ────────────────────────────────────────────────

    @Test
    void publishDraft_autoArchivesPreviousPublishedVersion() throws Exception {
        publishProgram(programId);

        JsonNode draft = createDraft(programId);
        Long draftId = draft.get("id").asLong();

        mockMvc.perform(post("/api/v1/programs/{id}/publish", draftId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISHED"));

        mockMvc.perform(get("/api/v1/programs/{id}", programId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ARCHIVED"));

        mockMvc.perform(get("/api/v1/programs/{id}", draftId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISHED"));
    }

    @Test
    void publishProgram_withoutDraftLineage_doesNotAffectOthers() throws Exception {
        publishProgram(programId);

        Long otherEsId = insertEducationSystem(userId);
        Long otherProgramId = insertProgram(otherEsId, userId);
        Long otherGradeLevelId = insertGradeLevel(otherEsId, userId);
        Long otherPgId = insertProgramGrade(otherProgramId, otherGradeLevelId, userId);
        insertProgramGradeSubject(otherPgId, insertSubject());
        publishProgram(otherProgramId);

        mockMvc.perform(get("/api/v1/programs/{id}", otherProgramId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISHED"));
    }
}
