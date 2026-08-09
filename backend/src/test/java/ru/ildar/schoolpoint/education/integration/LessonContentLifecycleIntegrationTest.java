package ru.ildar.schoolpoint.education.integration;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Полный HTTP-контур документа урока и media-ассетов на H2.
 * <p>
 * Иерархия создаётся нативным SQL (как в других integration-тестах).
 * Покрывает: lifecycle (draft → publish v1 → no-op guard → v2 → unpublish →
 * archive → restore), оптимистичную блокировку черновика, media upload/download,
 * cross-lesson guard и роль-зависимый отказ (403).
 */
@TestPropertySource(properties = "schoolpoint.media.storage-path=${java.io.tmpdir}/schoolpoint-it-media")
class LessonContentLifecycleIntegrationTest extends BaseIntegrationTest {

    private static final String ADMIN_EMAIL = "lc-admin@test.com";
    private static final String ADMIN_PASSWORD = "admin123";
    private static final String STUDENT_EMAIL = "lc-student@test.com";
    private static final String STUDENT_PASSWORD = "student123";

    private String adminToken;
    private String studentToken;

    private Long lessonA;
    private Long lessonB;
    private Long topicA;

    private long seq = 0;

    @PersistenceContext
    private EntityManager em;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createSystemAdmin(ADMIN_EMAIL, ADMIN_PASSWORD);
        testUserFactory.createStudent(STUDENT_EMAIL, STUDENT_PASSWORD);
        adminToken = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);
        studentToken = identityTestHelper.loginAndGetToken(STUDENT_EMAIL, STUDENT_PASSWORD);

        Long userId = insertUser();
        Long esId = insertEducationSystem(userId);
        Long subjectTypeId = insertSubjectType(esId, userId);
        Long subjectId = insertSubject(subjectTypeId);
        Long programId = insertProgram(esId, userId);
        Long gradeLevelId = insertGradeLevel(esId, userId);
        insertProgramGrade(programId, gradeLevelId, userId);
        Long pgsId = insertProgramGradeSubject(programId, subjectId, gradeLevelId, userId);
        Long topicA2 = insertTopic(pgsId, userId);
        Long topicB = insertTopic(pgsId, userId);
        topicA = topicA2;
        lessonA = insertLesson(topicA, userId);
        lessonB = insertLesson(topicB, userId);
    }

    // ── Lifecycle ─────────────────────────────────────────────────

    @Test
    @DisplayName("Lifecycle: draft → publish v1 → no-op → v2 → unpublish → republish → archive → restore")
    void fullLifecycle() throws Exception {
        saveDraft(lessonA, null, CONTENT_TEXT);

        mockMvc.perform(post(publishUrl(topicA, lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publishedVersion").value(1))
                .andExpect(jsonPath("$.snapshotId").isNotEmpty());

        assertLessonDb(lessonA, "PUBLISHED", 1);
        assertEquals(1, publishedSnapshotCount(lessonA));

        mockMvc.perform(post(publishUrl(topicA, lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isBadRequest());

        saveDraft(lessonA, 1, CONTENT_TEXT_2);
        mockMvc.perform(post(publishUrl(topicA, lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publishedVersion").value(2));
        assertEquals(2, publishedSnapshotCount(lessonA));

        mockMvc.perform(post(unpublishUrl(topicA, lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publishedVersion").isEmpty());
        assertEquals(2, publishedSnapshotCount(lessonA));

        saveDraft(lessonA, 2, CONTENT_TEXT_2);
        mockMvc.perform(post(publishUrl(topicA, lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publishedVersion").value(3));

        mockMvc.perform(post(archiveUrl(topicA, lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
        assertLessonDb(lessonA, "ARCHIVED", 3);
        mockMvc.perform(put(docUrl(lessonA)).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(null, CONTENT_TEXT_2)))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post(restoreUrl(topicA, lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
        assertLessonDb(lessonA, "PUBLISHED", 3);
    }

    @Test
    @DisplayName("Оптимистичная блокировка: расхождение expectedDocumentVersion → 409")
    void optimisticLockOverHttp() throws Exception {
        saveDraft(lessonA, null, CONTENT_TEXT);
        saveDraft(lessonA, 1, CONTENT_TEXT);
        expectDocumentVersion(lessonA, 2);

        mockMvc.perform(put(docUrl(lessonA)).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(1, CONTENT_TEXT)))
                .andExpect(status().isConflict());

        mockMvc.perform(put(docUrl(lessonA)).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(2, CONTENT_TEXT)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.documentVersion").value(3));
    }

    // ── Media ─────────────────────────────────────────────────────

    @Test
    @DisplayName("Upload → download → ссылка в своём документе; чужой asset → 400")
    void mediaAssetLifecycle() throws Exception {
        JsonNode asset = uploadPng(lessonA);

        mockMvc.perform(get("/api/v1/assets/" + asset.get("id").asLong() + "/download")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(content().bytes(tinyPng()));

        saveDraft(lessonA, null, imageContent(asset.get("assetUuid").asText()));

        mockMvc.perform(put(docUrl(lessonB)).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(null, imageContent(asset.get("assetUuid").asText()))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Media: подмена контента и превышение лимита → 400")
    void forgedUploadRejected() throws Exception {
        MockMultipartFile fake = new MockMultipartFile(
                "file", "photo.png", "image/png", "not a png at all".getBytes());
        mockMvc.perform(multipart(uploadUrl(lessonA)).file(fake)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isBadRequest());

        MockMultipartFile big = new MockMultipartFile(
                "file", "big.png", "image/png", new byte[11 * 1024 * 1024]);
        mockMvc.perform(multipart(uploadUrl(lessonA)).file(big)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isBadRequest());
    }

    // ── Security ──────────────────────────────────────────────────

    @Test
    @DisplayName("Студент без прав: 403 на документ, publish, загрузку и скачивание")
    void studentForbidden() throws Exception {
        mockMvc.perform(get(docUrl(lessonA)).header("Authorization", bearer(studentToken)))
                .andExpect(status().isForbidden());
        mockMvc.perform(post(publishUrl(topicA, lessonA)).header("Authorization", bearer(studentToken)))
                .andExpect(status().isForbidden());

        MockMultipartFile png = new MockMultipartFile("file", "photo.png", "image/png", tinyPng());
        mockMvc.perform(multipart(uploadUrl(lessonA)).file(png)
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/assets/1/download").header("Authorization", bearer(studentToken)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("ARCHIVED урок: upload отклоняется")
    void archivedLessonBlocksUpload() throws Exception {
        saveDraft(lessonA, null, CONTENT_TEXT);
        mockMvc.perform(post(publishUrl(topicA, lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
        mockMvc.perform(post(archiveUrl(topicA, lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
        mockMvc.perform(multipart(uploadUrl(lessonA)).file(
                        new MockMultipartFile("file", "photo.png", "image/png", tinyPng()))
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isBadRequest());
    }

    // ── HTTP helpers ──────────────────────────────────────────────

    private void saveDraft(Long lessonId, Integer expectedVersion, String content) throws Exception {
        mockMvc.perform(put(docUrl(lessonId)).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(expectedVersion, content)))
                .andExpect(status().isOk());
    }

    private JsonNode uploadPng(Long lessonId) throws Exception {
        MockMultipartFile png = new MockMultipartFile("file", "photo.png", "image/png", tinyPng());
        String response = mockMvc.perform(multipart(uploadUrl(lessonId)).file(png)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assetType").value("IMAGE"))
                .andExpect(jsonPath("$.assetUuid").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response);
    }

    private static String docUrl(Long lessonId) {
        return "/api/v1/lessons/" + lessonId + "/document";
    }

    private static String uploadUrl(Long lessonId) {
        return "/api/v1/lessons/" + lessonId + "/assets";
    }

    private static String publishUrl(Long topicId, Long lessonId) {
        return "/api/v1/topics/" + topicId + "/lessons/" + lessonId + "/publish";
    }

    private static String unpublishUrl(Long topicId, Long lessonId) {
        return "/api/v1/topics/" + topicId + "/lessons/" + lessonId + "/unpublish";
    }

    private static String archiveUrl(Long topicId, Long lessonId) {
        return "/api/v1/topics/" + topicId + "/lessons/" + lessonId + "/archive";
    }

    private static String restoreUrl(Long topicId, Long lessonId) {
        return "/api/v1/topics/" + topicId + "/lessons/" + lessonId + "/restore";
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }

    private static String body(Integer expectedVersion, String content) {
        return """
                {"expectedDocumentVersion": %s, "content": %s}
                """.formatted(expectedVersion == null ? "null" : expectedVersion, content);
    }

    // ── DB helpers ────────────────────────────────────────────────

    private void expectDocumentVersion(Long lessonId, int version) throws Exception {
        mockMvc.perform(get(docUrl(lessonId)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.documentVersion").value(version));
    }

    private void assertLessonDb(Long lessonId, String status, Integer publishedVersion) {
        Object[] row = (Object[]) em.createNativeQuery(
                        "SELECT status, published_version FROM lesson WHERE id = :id")
                .setParameter("id", lessonId)
                .getSingleResult();
        assertEquals(status, row[0].toString(), "lesson.status");
        assertEquals(publishedVersion, row[1] == null ? null : ((Number) row[1]).intValue(),
                "lesson.published_version");
    }

    private long publishedSnapshotCount(Long lessonId) {
        return ((Number) em.createNativeQuery(
                "SELECT COUNT(*) FROM lesson_document WHERE lesson_id = :id AND status = 'PUBLISHED'")
                .setParameter("id", lessonId)
                .getSingleResult()).longValue();
    }

    // ── Hierarchy fixtures (нативный SQL, как в CopyOnWriteIntegrationTest) ──

    private String uniqueCode() {
        return "lc" + (++seq);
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
                VALUES (:code, 'LC Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertProgram(Long esId, Long userId) {
        String title = "LC Program " + uniqueCode();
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
                VALUES (:code, 'LC Type', 'key.lc.type', 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code).setParameter("esId", esId).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_type WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSubject(Long subjectTypeId) {
        String name = "LC Subject " + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
                VALUES (:name, 'key.lc.subject', :typeId, 1, true, NOW(), NOW())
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
                VALUES (:pgsId, :code, 'LC Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, :userId, :userId, NOW(), NOW())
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
                VALUES (:topicId, :code, 'LC Lesson', 1, 'DRAFT', 1, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("topicId", topicId).setParameter("code", code).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM lesson WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private static byte[] tinyPng() {
        byte[] png = new byte[24];
        byte[] signature = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
        System.arraycopy(signature, 0, png, 0, 8);
        byte[] ihdr = new byte[]{
                0x00, 0x00, 0x00, 0x0D, 'I', 'H', 'D', 'R',
                0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01};
        System.arraycopy(ihdr, 0, png, 8, 16);
        return png;
    }

    private static final String CONTENT_TEXT = """
            {"schemaVersion": 1, "blocks": [{"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1, "data": {
              "children": [{"type": "text", "text": "Первая версия"}]}}]}""";

    private static final String CONTENT_TEXT_2 = """
            {"schemaVersion": 1, "blocks": [{"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1, "data": {
              "children": [{"type": "text", "text": "Вторая версия"}]}}]}""";

    private static String imageContent(String assetUuid) {
        return """
                {"schemaVersion": 1, "blocks": [{"id": "33333333-3333-3333-3333-333333333333", "type": "IMAGE", "version": 1, "data": {
                  "assetId": "%s", "alt": "pic", "caption": ""}}]}
                """.formatted(assetUuid);
    }
}