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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * HTTP-контур DRAWING-блока: сохранение verbatim через существующий
 * PUT /lessons/{id}/document, GET без потерь, JSONB-персистентность,
 * 400 на невалидный рисунок, оптимистичная блокировка (409).
 * <p>
 * Отдельного endpoint'а нет: DRAWING — обычный generic block в content JSONB.
 */
@TestPropertySource(properties = "schoolpoint.media.storage-path=${java.io.tmpdir}/schoolpoint-it-drawing")
class LessonDocumentDrawingIntegrationTest extends BaseIntegrationTest {

    private static final String ADMIN_EMAIL = "drawing-admin@test.com";
    private static final String ADMIN_PASSWORD = "admin123";

    private static final String BLOCK_ID = "a1b2c3d4-1111-2222-3333-444455556666";
    private static final String STROKE_ID = "b2c3d4e5-1111-2222-3333-444455556666";

    private static final String CONTENT_DRAWING = """
            {"schemaVersion": 1, "blocks": [{"id": "%s", "type": "DRAWING", "version": 1, "data": {
              "strokes": [
                {"id": "%s", "color": "#5c6bc0", "width": 3,
                 "points": [{"x": 100.25, "y": 200.75}, {"x": 150.5, "y": 250.5}]},
                {"id": "%s", "color": "#ff5733", "width": 5,
                 "points": [{"x": -12.5, "y": 3.25}, {"x": 0, "y": 0}]}
              ]}}]}
            """.formatted(BLOCK_ID, STROKE_ID, STROKE_ID);

    private static final String CONTENT_DRAWING_V2 = """
            {"schemaVersion": 1, "blocks": [{"id": "%s", "type": "DRAWING", "version": 1, "data": {
              "strokes": [
                {"id": "%s", "color": "#123abc", "width": 8,
                 "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}, {"x": 5, "y": 6}]}
              ]}}]}
            """.formatted(BLOCK_ID, STROKE_ID);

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
    @DisplayName("PUT/GET: DRAWING сохраняется verbatim через существующий document API, draft v1 создаётся")
    void saveDraftWithDrawingRoundTrip() throws Exception {
        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(null, CONTENT_DRAWING)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.documentVersion").value(1))
                .andExpect(jsonPath("$.draft.schemaVersion").value(1));

        String response = mockMvc.perform(get(docUrl()).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.documentVersion").value(1))
                .andExpect(jsonPath("$.draft.content.blocks[0].type").value("DRAWING"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.strokes[0].id").value(STROKE_ID))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.strokes[0].color").value("#5c6bc0"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.strokes[0].width").value(3))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.strokes[0].points[0].x").value(100.25))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.strokes[0].points[0].y").value(200.75))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.strokes[1].points[0].x").value(-12.5))
                .andReturn().getResponse().getContentAsString();

        assertDraftContentIdentical(response, CONTENT_DRAWING);
        assertDbContentIdentical(CONTENT_DRAWING);
    }

    @Test
    @DisplayName("Обновление draft v2: DRAWING перезаписывается verbatim, версия растёт")
    void updateDraftWithDrawingRoundTrip() throws Exception {
        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(null, CONTENT_DRAWING)))
                .andExpect(status().isOk());

        String response = mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(1, CONTENT_DRAWING_V2)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.documentVersion").value(2))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.strokes[0].color").value("#123abc"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.strokes[0].width").value(8))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.strokes[0].points[2].x").value(5))
                .andReturn().getResponse().getContentAsString();

        assertDraftContentIdentical(response, CONTENT_DRAWING_V2);
        assertDbContentIdentical(CONTENT_DRAWING_V2);
    }

    @Test
    @DisplayName("Невалидный DRAWING (нет points, ширина 0) → 400 DOCUMENT_INVALID")
    void invalidDrawingRejected400() throws Exception {
        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(null, drawingWithRawData("""
                                {"strokes": [{"id": "%s", "color": "#000000", "width": 3}]}
                                """.formatted(STROKE_ID)))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("DOCUMENT_INVALID"));

        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(null, drawingWithRawData("""
                                {"strokes": [{"id": "%s", "color": "#000000", "width": 0,
                                  "points": [{"x": 1, "y": 2}]}]}
                                """.formatted(STROKE_ID)))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("DOCUMENT_INVALID"));
    }

    @Test
    @DisplayName("DRAWING data.strokes = строка (а не массив) → 400 DOCUMENT_INVALID (dispatch через production entry point)")
    void drawingStrokesWrongShapeRejected400() throws Exception {
        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(null, drawingWithRawData("""
                                {"strokes": "invalid"}"""))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("DOCUMENT_INVALID"));
    }

    @Test
    @DisplayName("Оптимистичная блокировка: расхождение expectedDocumentVersion → 409")
    void optimisticLockWithDrawing() throws Exception {
        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(null, CONTENT_DRAWING)))
                .andExpect(status().isOk());

        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(1, CONTENT_DRAWING)))
                .andExpect(status().isOk());

        mockMvc.perform(put(docUrl()).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(1, CONTENT_DRAWING)))
                .andExpect(status().isConflict());
    }

    // ── helpers ──────────────────────────────────────────────────────────

    private void assertDraftContentIdentical(String responseBody, String originalContent) throws Exception {
        JsonNode draftContent = objectMapper.readTree(responseBody).path("draft").path("content");
        JsonNode original = objectMapper.readTree(originalContent);
        assertTrue(draftContent.equals(original), "draft content должен быть идентичен отправленному");
    }

    private void assertDbContentIdentical(String originalContent) throws Exception {
        String persisted = (String) em.createNativeQuery(
                        "SELECT CAST(content AS VARCHAR) FROM lesson_document WHERE lesson_id = :id AND status = 'DRAFT'")
                .setParameter("id", lessonId)
                .getSingleResult();
        JsonNode persistedNode = objectMapper.readTree(persisted);
        JsonNode original = objectMapper.readTree(originalContent);
        assertTrue(persistedNode.equals(original), "JSONB content должен быть идентичен отправленному");
    }

    private String docUrl() {
        return "/api/v1/lessons/" + lessonId + "/document";
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }

    private static String body(Integer expectedVersion, String content) {
        return """
                {"expectedDocumentVersion": %s, "content": %s}
                """.formatted(expectedVersion == null ? "null" : expectedVersion, content);
    }

    private static String drawingWithRawData(String rawData) {
        return """
                {"schemaVersion": 1, "blocks": [{"id": "%s", "type": "DRAWING", "version": 1, "data": %s}]}
                """.formatted(BLOCK_ID, rawData);
    }

    // ── Hierarchy fixtures (нативный SQL, как в LessonDocumentMarksIntegrationTest) ──

    private String uniqueCode() {
        return "dr" + (++seq);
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
                VALUES (:code, 'Drawing Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertProgram(Long esId, Long userId) {
        String title = "Drawing Program " + uniqueCode();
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
                VALUES (:code, 'Drawing Type', 'key.dr.type', 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code).setParameter("esId", esId).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_type WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSubject(Long subjectTypeId) {
        String name = "Drawing Subject " + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
                VALUES (:name, 'key.dr.subject', :typeId, 1, true, NOW(), NOW())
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
                VALUES (:pgsId, :code, 'Drawing Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, :userId, :userId, NOW(), NOW())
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
                VALUES (:topicId, :code, 'Drawing Lesson', 1, 'DRAFT', 1, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("topicId", topicId).setParameter("code", code).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM lesson WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }
}