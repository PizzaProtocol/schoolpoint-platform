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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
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
    @DisplayName("GET /topics/{topicId}/lessons returns 200 with empty list when no lessons exist")
    void listLessons_emptyTopic_returnsEmptyPage() throws Exception {
        Long emptyTopic = insertTopic(
                ((Number) em.createNativeQuery(
                        "SELECT program_grade_subject_id FROM topic WHERE id = :id")
                        .setParameter("id", topicA).getSingleResult()).longValue(),
                insertUser()
        );

        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons", emptyTopic)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content").isEmpty())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    @DisplayName("GET /topics/{topicId}/lessons with null search returns all lessons")
    void listLessons_nullSearch_returnsAll() throws Exception {
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons", topicA)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].id").value(lessonA));
    }

    @Test
    @DisplayName("GET /topics/{topicId}/lessons with search filter works")
    void listLessons_withSearch_returnsMatching() throws Exception {
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons", topicA)
                        .param("search", "LC")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content.length()").value(1));

        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons", topicA)
                        .param("search", "nonexistent")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content").isEmpty());
    }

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

        mockMvc.perform(get(downloadUrl(topicA, lessonA, asset.get("id").asLong()))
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

    // ── Activity search regression ──────────────────────────────────

    @Test
    @DisplayName("GET /lessons/{lessonId}/activities with null search returns all")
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
    @DisplayName("GET /lessons/{lessonId}/activities with empty string search returns all")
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
    @DisplayName("GET /lessons/{lessonId}/activities with blank-only search returns all")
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
    @DisplayName("GET /lessons/{lessonId}/activities search by title")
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
    @DisplayName("GET /lessons/{lessonId}/activities search by code")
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
    @DisplayName("GET /lessons/{lessonId}/activities search is case-insensitive")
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
    @DisplayName("GET /lessons/{lessonId}/activities no matches returns empty")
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
    @DisplayName("GET /lessons/{lessonId}/activities on empty lesson returns empty")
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
        mockMvc.perform(get(downloadUrl(topicA, lessonA, 1L)).header("Authorization", bearer(studentToken)))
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
        MockMultipartFile png = new MockMultipartFile("file", "photo.png", "image/png", tinyPng());
        mockMvc.perform(multipart(uploadUrl(lessonA)).file(png)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isBadRequest());
    }

    // ── Draft-first create (POST) ─────────────────────────────────

    @Test
    @DisplayName("POST /topics/{topicId}/lessons: минимальный DRAFT без body (code/sortOrder генерируются, title=null)")
    void createLesson_minimalDraft_returnsDraftWithoutMetadata() throws Exception {
        String response = mockMvc.perform(post("/api/v1/topics/{topicId}/lessons", topicA)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.title").doesNotExist())
                .andExpect(jsonPath("$.description").doesNotExist())
                .andExpect(jsonPath("$.estimatedMinutes").doesNotExist())
                .andExpect(jsonPath("$.code").isNotEmpty())
                .andExpect(jsonPath("$.sortOrder").isNumber())
                .andReturn().getResponse().getContentAsString();
        Long newLessonId = objectMapper.readTree(response).get("id").asLong();
        assertLessonDb(newLessonId, "DRAFT", null);
        assertEquals(0L, lessonDocumentCount(newLessonId), "draft-first create must not create a document row");
    }

    @Test
    @DisplayName("POST затем GET /topics/{topicId}/lessons: созданный урок появляется в списке")
    void createLesson_thenList_containsCreatedLesson() throws Exception {
        String response = mockMvc.perform(post("/api/v1/topics/{topicId}/lessons", topicA)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        long newLessonId = objectMapper.readTree(response).get("id").asLong();

        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons", topicA)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2))
                .andExpect(jsonPath("$.content[?(@.id == " + newLessonId + ")]").exists())
                .andExpect(jsonPath("$.content[?(@.id == " + newLessonId + ")].status").value("DRAFT"));
    }

    // ── PATCH семантика ───────────────────────────────────────────

    @Test
    @DisplayName("PATCH: частичное обновление не трогает отсутствующие поля")
    void patchLesson_partialUpdate_keepsAbsentFields() throws Exception {
        String patchUrl = "/api/v1/topics/{topicId}/lessons/{id}";
        mockMvc.perform(patch(patchUrl, topicA, lessonA)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\": \"Новый заголовок\", \"description\": \"Описание\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Новый заголовок"))
                .andExpect(jsonPath("$.description").value("Описание"));

        mockMvc.perform(patch(patchUrl, topicA, lessonA)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"estimatedMinutes\": 45}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Новый заголовок"))
                .andExpect(jsonPath("$.description").value("Описание"))
                .andExpect(jsonPath("$.estimatedMinutes").value(45));
    }

    @Test
    @DisplayName("PATCH: явный null очищает поле")
    void patchLesson_explicitNull_clearsField() throws Exception {
        String patchUrl = "/api/v1/topics/{topicId}/lessons/{id}";
        mockMvc.perform(patch(patchUrl, topicA, lessonA)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\": \"T\", \"description\": \"D\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch(patchUrl, topicA, lessonA)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\": \"T2\", \"description\": null}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("T2"))
                .andExpect(jsonPath("$.description").doesNotExist());
    }

    @Test
    @DisplayName("PATCH: неизвестное поле → 400")
    void patchLesson_unknownField_returns400() throws Exception {
        mockMvc.perform(patch("/api/v1/topics/{topicId}/lessons/{id}", topicA, lessonA)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"unknownField\": 1}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("PATCH: blank title → 400")
    void patchLesson_blankTitle_returns400() throws Exception {
        mockMvc.perform(patch("/api/v1/topics/{topicId}/lessons/{id}", topicA, lessonA)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\": \"  \"}"))
                .andExpect(status().isBadRequest());
    }

    // ── PUT document: no-mutation ─────────────────────────────────

    @Test
    @DisplayName("PUT document: TEXT hideMode/hiddenByDefault сохраняются и читаются после reload (200)")
    void putDocument_textHideSettings_roundTrip() throws Exception {
        String contentWithHide = """
                {"schemaVersion": 1, "blocks": [
                  {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1,
                   "position": {"x": 10, "y": 20},
                   "data": {
                     "children": [{"type": "paragraph", "children": [{"type": "text", "text": "Секретный текст"}]}],
                     "hideMode": "blur",
                     "hiddenByDefault": true
                   }},
                  {"id": "b2c3d4e5-1111-2222-3333-444455556666", "type": "TEXT", "version": 1,
                   "position": {"x": 10, "y": 220},
                   "data": {"children": [{"type": "paragraph", "children": [{"type": "text", "text": "Второй блок"}]}]}}
                ]}
                """;
        String docUrl = "/api/v1/topics/" + topicA + "/lessons/" + lessonA + "/document";
        mockMvc.perform(put(docUrl).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(null, contentWithHide)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.content.blocks[0].id").value("a1b2c3d4-1111-2222-3333-444455556666"))
                .andExpect(jsonPath("$.draft.content.blocks[1].id").value("b2c3d4e5-1111-2222-3333-444455556666"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.hideMode").value("blur"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.hiddenByDefault").value(true));

        mockMvc.perform(get(docUrl).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.content.blocks[0].id").value("a1b2c3d4-1111-2222-3333-444455556666"))
                .andExpect(jsonPath("$.draft.content.blocks[1].id").value("b2c3d4e5-1111-2222-3333-444455556666"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.hideMode").value("blur"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.hiddenByDefault").value(true));
    }

    @Test
    @DisplayName("PUT document: TEXT с inline-answer (Cloze) и blanks сохраняется и перечитывается без потерь (200)")
    void putDocument_inlineAnswerCloze_roundTrip() throws Exception {
        String contentWithCloze = """
                {"schemaVersion": 1, "blocks": [
                  {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1,
                   "position": {"x": 10, "y": 20},
                   "data": {
                     "children": [
                       {"type": "paragraph", "children": [
                         {"type": "text", "text": "My name is "},
                         {"type": "inline-answer", "id": "blank_1", "answerType": "TEXT"}
                       ]},
                       {"type": "list", "ordered": false, "items": [
                         {"type": "list-item", "children": [
                           {"type": "paragraph", "children": [
                             {"type": "inline-answer", "id": "answer_2", "answerType": "NUMBER"}
                           ]}
                         ]}
                       ]}
                     ],
                     "blanks": {
                       "blank_1": {"id": "blank_1", "answers": ["Anna"], "caseSensitive": false},
                       "answer_2": {"id": "answer_2", "answers": ["42"]}
                     }
                   }}
                ]}
                """;
        String docUrl = "/api/v1/topics/" + topicA + "/lessons/" + lessonA + "/document";
        mockMvc.perform(put(docUrl).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(null, contentWithCloze)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].children[1].type").value("inline-answer"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].children[1].id").value("blank_1"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.blanks.blank_1.answers[0]").value("Anna"));

        mockMvc.perform(get(docUrl).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].children[1].type").value("inline-answer"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].children[1].id").value("blank_1"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].children[1].answerType").value("TEXT"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[1].items[0].children[0].children[0].type").value("inline-answer"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.blanks.blank_1.answers[0]").value("Anna"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.blanks.answer_2.answers[0]").value("42"));
    }

    @Test
    @DisplayName("PUT document: последовательные save создают ревизии v1 → v2 (инкремент на каждый PUT)")
    void putDocument_sequentialSaves_incrementDocumentVersion() throws Exception {
        saveDraft(lessonA, null, CONTENT_TEXT);
        expectDocumentVersion(lessonA, 1);
        saveDraft(lessonA, 1, CONTENT_TEXT);
        expectDocumentVersion(lessonA, 2);
        assertEquals(1L, lessonDocumentCount(lessonA), "одна DRAFT-строка на все ревизии (мутация, не копирование)");
    }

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

    private static String downloadUrl(Long topicId, Long lessonId, Long assetId) {
        return "/api/v1/topics/" + topicId + "/lessons/" + lessonId + "/assets/" + assetId + "/download";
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

    private long lessonDocumentCount(Long lessonId) {
        return ((Number) em.createNativeQuery(
                "SELECT COUNT(*) FROM lesson_document WHERE lesson_id = :id")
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

    private void insertActivity(Long lessonId, String code, String title) {
        Long userId = ((Number) em.createNativeQuery("SELECT id FROM users WHERE email = :email")
                .setParameter("email", ADMIN_EMAIL).getSingleResult()).longValue();
        em.createNativeQuery("""
                INSERT INTO activity (lesson_id, code, title, description, activity_type, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:lessonId, :code, :title, 'desc', 'TASK', 1, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("lessonId", lessonId)
                .setParameter("code", code)
                .setParameter("title", title)
                .setParameter("userId", userId)
                .executeUpdate();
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

    // ── Dashboard drafts API ────────────────────────────────────────

    @Test
    @DisplayName("GET /lessons/drafts: возвращает DRAFT уроки, отсортированные по updatedAt DESC")
    void draftsEndpoint_returnsDraftLessonsSortedByUpdatedAtDesc() throws Exception {
        saveDraft(lessonA, null, CONTENT_TEXT);
        saveDraft(lessonB, null, CONTENT_TEXT_2);

        mockMvc.perform(get("/api/v1/lessons/drafts").header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content.length()").value(2))
                .andExpect(jsonPath("$.content[0].status").value("DRAFT"))
                .andExpect(jsonPath("$.content[0].topicId").isNumber())
                .andExpect(jsonPath("$.content[0].topicTitle").isNotEmpty())
                .andExpect(jsonPath("$.content[0].code").isNotEmpty())
                .andExpect(jsonPath("$.content[0].updatedAt").isNotEmpty());
    }

    @Test
    @DisplayName("GET /lessons/drafts: не возвращает PUBLISHED уроки")
    void draftsEndpoint_doesNotReturnPublishedLessons() throws Exception {
        saveDraft(lessonA, null, CONTENT_TEXT);
        mockMvc.perform(post(publishUrl(topicA, lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
        saveDraft(lessonB, null, CONTENT_TEXT_2);

        mockMvc.perform(get("/api/v1/lessons/drafts").header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].id").value(lessonB));
    }

    @Test
    @DisplayName("GET /lessons/drafts: не возвращает ARCHIVED уроки")
    void draftsEndpoint_doesNotReturnArchivedLessons() throws Exception {
        saveDraft(lessonA, null, CONTENT_TEXT);
        mockMvc.perform(post(publishUrl(topicA, lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
        mockMvc.perform(post(archiveUrl(topicA, lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
        saveDraft(lessonB, null, CONTENT_TEXT_2);

        mockMvc.perform(get("/api/v1/lessons/drafts").header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].id").value(lessonB));
    }

    @Test
    @DisplayName("GET /lessons/drafts: пустой результат → пустая страница")
    void draftsEndpoint_emptyResult_returnsEmptyPage() throws Exception {
        em.createNativeQuery("UPDATE lesson SET is_deleted = true, deleted_at = NOW() WHERE is_deleted = false")
                .executeUpdate();

        mockMvc.perform(get("/api/v1/lessons/drafts").header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content").isEmpty())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    @DisplayName("GET /lessons/drafts: первый элемент — последний по updatedAt")
    void draftsEndpoint_firstElementIsMostRecentlyUpdated() throws Exception {
        saveDraft(lessonA, null, CONTENT_TEXT);

        mockMvc.perform(patch("/api/v1/topics/{topicId}/lessons/{id}", topicA, lessonA)
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\": \"Updated Lesson A\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/lessons/drafts").header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2))
                .andExpect(jsonPath("$.content[0].id").value(lessonA))
                .andExpect(jsonPath("$.content[1].id").value(lessonB));
    }

    @Test
    @DisplayName("GET /lessons/drafts: unfinishedOnly=true исключает готовые черновики")
    void draftsEndpoint_unfinishedOnlyFiltersOutReadyDrafts() throws Exception {
        mockMvc.perform(put("/api/v1/topics/{topicId}/lessons/{id}/readiness/author", topicA, lessonA)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authorReady").value(true));

        mockMvc.perform(get("/api/v1/lessons/drafts")
                        .param("unfinishedOnly", "true")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].id").value(lessonB))
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(get("/api/v1/lessons/drafts").header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2));
    }

    @Test
    @DisplayName("GET /lessons/drafts: при равном updatedAt сортировка стабильна — id DESC")
    void draftsEndpoint_equalUpdatedAt_sortedByIdDesc() throws Exception {
        em.createNativeQuery("UPDATE lesson SET updated_at = TIMESTAMP '2026-01-01 00:00:00' "
                        + "WHERE id IN (:lessonA, :lessonB)")
                .setParameter("lessonA", lessonA)
                .setParameter("lessonB", lessonB)
                .executeUpdate();

        mockMvc.perform(get("/api/v1/lessons/drafts")
                        .param("sort", "updatedAt,desc")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2))
                .andExpect(jsonPath("$.content[0].id").value(Math.max(lessonA, lessonB)))
                .andExpect(jsonPath("$.content[1].id").value(Math.min(lessonA, lessonB)));
    }

    @Test
    @DisplayName("GET /lessons/drafts: студент без прав → 403")
    void draftsEndpoint_studentForbidden() throws Exception {
        mockMvc.perform(get("/api/v1/lessons/drafts").header("Authorization", bearer(studentToken)))
                .andExpect(status().isForbidden());
    }

    // ── Draft isolation: Teacher A vs Teacher B ────────────────────

    @Test
    @DisplayName("GET /lessons/drafts: Admin A видит только свои draft'ы, не видит draft'ы Admin B")
    void draftsEndpoint_adminSeesOnlyOwnDrafts() throws Exception {
        String adminAEmail = "draft-iso-admin-a@test.com";
        String adminAPassword = "adminA123";
        String adminBEmail = "draft-iso-admin-b@test.com";
        String adminBPassword = "adminB123";

        testUserFactory.createSystemAdmin(adminAEmail, adminAPassword);
        testUserFactory.createSystemAdmin(adminBEmail, adminBPassword);

        String adminAToken = identityTestHelper.loginAndGetToken(adminAEmail, adminAPassword);
        String adminBToken = identityTestHelper.loginAndGetToken(adminBEmail, adminBPassword);

        Long adminAUserId = getUser_id(adminAEmail);
        Long adminBUserId = getUser_id(adminBEmail);

        Long topicForA = insertTopic(
                ((Number) em.createNativeQuery(
                        "SELECT program_grade_subject_id FROM topic WHERE id = :id")
                        .setParameter("id", topicA).getSingleResult()).longValue(),
                adminAUserId
        );
        Long topicForB = insertTopic(
                ((Number) em.createNativeQuery(
                        "SELECT program_grade_subject_id FROM topic WHERE id = :id")
                        .setParameter("id", topicA).getSingleResult()).longValue(),
                adminBUserId
        );

        Long draftA = insertLesson(topicForA, adminAUserId);
        Long draftB = insertLesson(topicForB, adminBUserId);

        saveDraftAs(adminAToken, draftA, null, CONTENT_TEXT);
        saveDraftAs(adminBToken, draftB, null, CONTENT_TEXT_2);

        mockMvc.perform(get("/api/v1/lessons/drafts").header("Authorization", bearer(adminAToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].id").value(draftA));

        mockMvc.perform(get("/api/v1/lessons/drafts").header("Authorization", bearer(adminBToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].id").value(draftB));
    }

    @Test
    @DisplayName("GET /lessons/drafts: anonymous → 401/403")
    void draftsEndpoint_anonymousForbidden() throws Exception {
        mockMvc.perform(get("/api/v1/lessons/drafts"))
                .andExpect(status().isUnauthorized());
    }

    private Long getUser_id(String email) {
        return ((Number) em.createNativeQuery("SELECT id FROM users WHERE email = :email")
                .setParameter("email", email).getSingleResult()).longValue();
    }

    private void saveDraftAs(String token, Long lessonId, Integer expectedVersion, String content) throws Exception {
        mockMvc.perform(put(docUrl(lessonId)).header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content(body(expectedVersion, content)))
                .andExpect(status().isOk());
    }

    // ── Document GET/PUT authorization ─────────────────────────────

    @Test
    @DisplayName("GET /lessons/{id}/document: Owner → 200 OK")
    void documentGet_ownerCanAccess() throws Exception {
        saveDraft(lessonA, null, CONTENT_TEXT);

        mockMvc.perform(get(docUrl(lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.content").isNotEmpty());
    }

    @Test
    @DisplayName("PUT /lessons/{id}/document: Owner → 200 OK")
    void documentPut_ownerCanSave() throws Exception {
        mockMvc.perform(put(docUrl(lessonA)).header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(null, CONTENT_TEXT)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.documentVersion").value(1));
    }

    @Test
    @DisplayName("GET /lessons/{id}/document: Non-owner with LESSON_VIEW → 200 OK (read access matches canonical GET)")
    void documentGet_nonOwnerCanRead() throws Exception {
        String adminBEmail = "doc-auth-admin-b@test.com";
        String adminBPassword = "adminB123";
        testUserFactory.createSystemAdmin(adminBEmail, adminBPassword);
        String adminBToken = identityTestHelper.loginAndGetToken(adminBEmail, adminBPassword);

        saveDraft(lessonA, null, CONTENT_TEXT);

        mockMvc.perform(get(docUrl(lessonA)).header("Authorization", bearer(adminBToken)))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("PUT /lessons/{id}/document: Non-owner → 403 FORBIDDEN")
    void documentPut_nonOwnerForbidden() throws Exception {
        String adminBEmail = "doc-auth-put-admin-b@test.com";
        String adminBPassword = "adminB123";
        testUserFactory.createSystemAdmin(adminBEmail, adminBPassword);
        String adminBToken = identityTestHelper.loginAndGetToken(adminBEmail, adminBPassword);

        saveDraft(lessonA, null, CONTENT_TEXT);

        mockMvc.perform(put(docUrl(lessonA)).header("Authorization", bearer(adminBToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(1, CONTENT_TEXT_2)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /lessons/{id}/document: Student without LESSON_VIEW → 403")
    void documentGet_studentForbidden() throws Exception {
        mockMvc.perform(get(docUrl(lessonA)).header("Authorization", bearer(studentToken)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("PUT /lessons/{id}/document: Student without LESSON_EDIT → 403")
    void documentPut_studentForbidden() throws Exception {
        mockMvc.perform(put(docUrl(lessonA)).header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON).content(body(null, CONTENT_TEXT)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /lessons/{id}/document: Non-existent lesson → 404")
    void documentGet_nonExistentLesson() throws Exception {
        mockMvc.perform(get(docUrl(999999L)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Full round-trip: Teacher A creates draft, saves content, reloads — content matches")
    void documentRoundTrip_ownerCanSaveAndReload() throws Exception {
        saveDraft(lessonA, null, CONTENT_TEXT);

        mockMvc.perform(get(docUrl(lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.documentVersion").value(1))
                .andExpect(jsonPath("$.draft.content.blocks[0].type").value("TEXT"))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].text").value("Первая версия"));

        saveDraft(lessonA, 1, CONTENT_TEXT_2);

        mockMvc.perform(get(docUrl(lessonA)).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.documentVersion").value(2))
                .andExpect(jsonPath("$.draft.content.blocks[0].data.children[0].text").value("Вторая версия"));
    }
}