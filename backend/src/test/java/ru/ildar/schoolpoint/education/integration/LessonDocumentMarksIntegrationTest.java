package ru.ildar.schoolpoint.education.integration;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * HTTP-контур object-марков textColor/fontSize: сохранение verbatim, GET без
 * потерь, publish/deep-copy, 400 на невалидные marks, оптимистичная блокировка.
 */
@TestPropertySource(properties = "schoolpoint.media.storage-path=${java.io.tmpdir}/schoolpoint-it-marks")
class LessonDocumentMarksIntegrationTest extends BaseIntegrationTest {

    private static final String ADMIN_EMAIL = "marks-admin@test.com";
    private static final String ADMIN_PASSWORD = "admin123";

    private String adminToken;
    private Long lessonId;
    private Long topicId;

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
        topicId = insertTopic(pgsId, userId);
        lessonId = insertLesson(topicId, userId);
    }

    @Test
    @DisplayName("PUT/GET: marks сохраняются verbatim (регистр цвета не нормализуется), draft v1 создаётся")
    void saveDraftWithMarksRoundTrip() throws Exception {
        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(null, CONTENT_WITH_MARKS)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.documentVersion").value(1))
                .andExpect(jsonPath("$.draft.schemaVersion").value(1));

        mockMvc.perform(get(docUrl()).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.documentVersion").value(1))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].marks[0]").value("bold"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].marks[1]").value("italic"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].marks[2].type").value("textColor"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].marks[2].color").value("#ff5733"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].marks[3].type").value("fontSize"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].marks[3].value").value(24));
    }

    @Test
    @DisplayName("Publish: PUBLISHED-снапшот сохраняет marks через deep-copy и независим от последующего изменения draft")
    void publishPreservesMarks() throws Exception {
        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(null, CONTENT_WITH_MARKS)))
                .andExpect(status().isOk());

        mockMvc.perform(post(publishUrl()).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publishedVersion").value(1));

        // draft v2 с новыми marks (текст тот же, marks другие)
        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(1, CONTENT_WITH_MARKS_V2)))
                .andExpect(status().isOk());

        // draft теперь содержит новые marks
        mockMvc.perform(get(docUrl()).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publishedVersion").value(1))
                .andExpect(jsonPath("$.draft.documentVersion").value(2))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].marks[2].type").value("textColor"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].marks[2].color").value("#123456"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].marks[3].type").value("fontSize"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].marks[3].value").value(32));

        // PUBLISHED-снапшот (deep-copy, immutable) по-прежнему содержит исходные marks
        assertPublishedMarks(publishedMarksNode());
    }

    private void assertPublishedMarks(JsonNode marks) {
        assertTrue(marks.isArray(), "marks должены быть массивом");
        assertAll(
                () -> assertEquals(4, marks.size(), "marks: размер"),
                () -> assertEquals("bold", marks.get(0).asText(), "marks[0]"),
                () -> assertEquals("italic", marks.get(1).asText(), "marks[1]"),
                () -> assertEquals("textColor", marks.get(2).path("type").asText(), "marks[2].type"),
                () -> assertEquals("#ff5733", marks.get(2).path("color").asText(), "marks[2].color"),
                () -> assertEquals("fontSize", marks.get(3).path("type").asText(), "marks[3].type"),
                () -> assertEquals(24, marks.get(3).path("value").asInt(), "marks[3].value")
        );
    }

    private JsonNode publishedMarksNode() throws Exception {
        String publishedContent = (String) em.createNativeQuery(
                        "SELECT CAST(content AS VARCHAR) FROM lesson_document WHERE lesson_id = :id AND status = 'PUBLISHED'")
                .setParameter("id", lessonId)
                .getSingleResult();
        return objectMapper.readTree(publishedContent)
                .path("blocks").get(0)
                .path("data").path("children").get(0)
                .path("marks");
    }

    @Test
    @DisplayName("Невалидные marks → 400 DOCUMENT_INVALID (named color, duplicate textColor, fontSize вне диапазона/строкой)")
    void invalidMarksRejected400() throws Exception {
        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(null, contentWithMark("""
                                {"type": "textColor", "color": "red"}"""))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("DOCUMENT_INVALID"));

        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(null, contentWithMark("""
                                [{"type": "textColor", "color": "#FF5733"}, {"type": "textColor", "color": "#123456"}]"""))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("DOCUMENT_INVALID"));

        // fontSize: 97 > MAX(96) — Java-валидатор
        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(null, contentWithMark("""
                                {"type": "fontSize", "value": 97}"""))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("DOCUMENT_INVALID"));

        // fontSize строкой — нарушение типа (JSON Schema / TextAstValidator)
        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(null, contentWithMark("""
                                {"type": "fontSize", "value": "24"}"""))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("DOCUMENT_INVALID"));
    }

    @Test
    @DisplayName("Оптимистичная блокировка: расхождение expectedDocumentVersion → 409 (контент с marks)")
    void optimisticLockWithMarks() throws Exception {
        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(null, CONTENT_WITH_MARKS)))
                .andExpect(status().isOk());
        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(1, CONTENT_WITH_MARKS)))
                .andExpect(status().isOk());

        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(1, CONTENT_WITH_MARKS)))
                .andExpect(status().isConflict());

        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(2, CONTENT_WITH_MARKS)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.documentVersion").value(3));
    }

    // ── helpers ──────────────────────────────────────────────────

    private String docUrl() {
        return "/api/v1/lessons/" + lessonId + "/document";
    }

    private String publishUrl() {
        return "/api/v1/topics/" + topicId + "/lessons/" + lessonId + "/publish";
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }

    private static String body(Integer expectedVersion, String content) {
        return """
                {"expectedDocumentVersion": %s, "content": %s}
                """.formatted(expectedVersion == null ? "null" : expectedVersion, content);
    }

    private static String contentWithMark(String markJson) {
        return """
                {"schemaVersion": 1, "blocks": [{"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1, "data": {
                  "children": [{"type": "text", "text": "Hello", "marks": %s}]}}]}
                """.formatted(markJson);
    }

    private static final String CONTENT_WITH_MARKS = contentWithMark("""
            ["bold", "italic", {"type": "textColor", "color": "#ff5733"}, {"type": "fontSize", "value": 24}]""");

    private static final String CONTENT_WITH_MARKS_V2 = contentWithMark("""
            ["bold", "italic", {"type": "textColor", "color": "#123456"}, {"type": "fontSize", "value": 32}]""");

    // ── Hierarchy fixtures (нативный SQL, как в LessonContentLifecycleIntegrationTest) ──

    private String uniqueCode() {
        return "mk" + (++seq);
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
                VALUES (:code, 'Marks Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertProgram(Long esId, Long userId) {
        String title = "Marks Program " + uniqueCode();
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
        em.createNativeQuery("""
                INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'Marks Type', 'key.mk.type', 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code).setParameter("esId", esId).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_type WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSubject(Long subjectTypeId) {
        String name = "Marks Subject " + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
                VALUES (:name, 'key.mk.subject', :typeId, 1, true, NOW(), NOW())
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
                VALUES (:pgsId, :code, 'Marks Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, :userId, :userId, NOW(), NOW())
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
                VALUES (:topicId, :code, 'Marks Lesson', 1, 'DRAFT', 1, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("topicId", topicId).setParameter("code", code).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM lesson WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }
}
