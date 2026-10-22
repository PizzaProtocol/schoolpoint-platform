package ru.ildar.schoolpoint.education.integration;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Vertical slice test for Lesson Readiness (criterion {@code MIN_EXERCISES}).
 *
 * <p>Covers:
 * <ul>
 *   <li>lazy default: lesson without requirements row reads as {@code minExercises=0};</li>
 *   <li>PUT creates the row, second PUT updates it (upsert);</li>
 *   <li>{@code actual} counts top-level {@code QUESTION_REFERENCE} blocks in the
 *       active DRAFT {@code lesson_document.content} (ADR-017); no draft = 0;</li>
 *   <li>evaluation matrix: required=5 with actual 3/5;</li>
 *   <li>validation: -1 and 1001 rejected with 400;</li>
 *   <li>authorization: {@code LESSON_VIEW} for GET, {@code LESSON_EDIT} for PUT,
 *       wrong topic scope rejected with 404.</li>
 * </ul>
 */
@DisplayName("Lesson Readiness: MIN_EXERCISES vertical slice")
class LessonReadinessIntegrationTest extends BaseIntegrationTest {

    private static final String ADMIN_PASSWORD = "admin123";
    private static final String STUDENT_PASSWORD = "student123";

    /**
     * Class-wide unique sequence. Native DDL ({@link #ensureExerciseReferencesTable})
     * auto-commits in H2 and defeats {@code @Transactional} rollback, so users and
     * codes must be unique across the whole class, not just per test.
     */
    private static final java.util.concurrent.atomic.AtomicLong SEQ =
            new java.util.concurrent.atomic.AtomicLong();

    private String adminEmail;
    private String studentEmail;

    private String adminToken;
    private String studentToken;

    private Long userId;
    private Long topicId;
    private Long otherTopicId;
    private Long lessonId;

    @PersistenceContext
    private EntityManager em;

    @BeforeEach
    void setUp() throws Exception {
        long n = SEQ.incrementAndGet();
        adminEmail = "readiness-admin-" + n + "@test.com";
        studentEmail = "readiness-student-" + n + "@test.com";

        testUserFactory.createSystemAdmin(adminEmail, ADMIN_PASSWORD);
        testUserFactory.createStudent(studentEmail, STUDENT_PASSWORD);

        adminToken = identityTestHelper.loginAndGetToken(adminEmail, ADMIN_PASSWORD);
        studentToken = identityTestHelper.loginAndGetToken(studentEmail, STUDENT_PASSWORD);

        userId = getUserId(adminEmail);

        Long esId = insertEducationSystem(userId);
        Long subjectTypeId = insertSubjectType(esId, userId);
        Long subjectId = insertSubject(subjectTypeId);
        Long programId = insertProgram(esId, userId);
        Long gradeLevelId = insertGradeLevel(esId, userId);
        insertProgramGrade(programId, gradeLevelId, userId);
        Long pgsId = insertProgramGradeSubject(programId, subjectId, gradeLevelId, userId);

        topicId = insertTopic(pgsId, userId);
        otherTopicId = insertTopic(pgsId, userId);
        lessonId = insertLesson(topicId, userId);
    }

    @Test
    @DisplayName("GET before PUT: lazy default minExercises=0, satisfied=true")
    void getBeforePut_lazyDefaultZero() throws Exception {
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{id}/readiness", topicId, lessonId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requirements.minExercises").value(0))
                .andExpect(jsonPath("$.progress.exercises.required").value(0))
                .andExpect(jsonPath("$.progress.exercises.actual").value(0))
                .andExpect(jsonPath("$.progress.exercises.satisfied").value(true))
                .andExpect(jsonPath("$.systemReady").value(true));
    }

    @Test
    @DisplayName("required=5 with 3 QUESTION_REFERENCE blocks: satisfied=false, systemReady=false")
    void requiredFiveWithThreeQuestionReferences_notSatisfied() throws Exception {
        insertDraftDocument(lessonId, 3, userId);

        mockMvc.perform(put("/api/v1/topics/{topicId}/lessons/{id}/readiness", topicId, lessonId)
                        .header("Authorization", bearer(adminToken))
                        .contentType("application/json")
                        .content("{\"minExercises\": 5}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requirements.minExercises").value(5))
                .andExpect(jsonPath("$.progress.exercises.required").value(5))
                .andExpect(jsonPath("$.progress.exercises.actual").value(3))
                .andExpect(jsonPath("$.progress.exercises.satisfied").value(false))
                .andExpect(jsonPath("$.systemReady").value(false));
    }

    @Test
    @DisplayName("required=5 with 5 QUESTION_REFERENCE blocks: satisfied=true, systemReady=true")
    void requiredFiveWithFiveQuestionReferences_satisfied() throws Exception {
        insertDraftDocument(lessonId, 5, userId);

        mockMvc.perform(put("/api/v1/topics/{topicId}/lessons/{id}/readiness", topicId, lessonId)
                        .header("Authorization", bearer(adminToken))
                        .contentType("application/json")
                        .content("{\"minExercises\": 5}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{id}/readiness", topicId, lessonId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.progress.exercises.actual").value(5))
                .andExpect(jsonPath("$.progress.exercises.satisfied").value(true))
                .andExpect(jsonPath("$.systemReady").value(true));
    }

    @Test
    @DisplayName("repeated placement of the same question counts per block")
    void repeatedQuestionReferences_countPerBlock() throws Exception {
        // 3 блока: два ссылаются на один и тот же questionId + один битый (вопрос удалён)
        insertDraftDocumentWithRepeatedAndBrokenRefs(lessonId, userId);

        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{id}/readiness", topicId, lessonId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.progress.exercises.actual").value(3));
    }

    @Test
    @DisplayName("empty editor: actual=0 regardless of bound exercise activities (legacy lesson 734)")
    void emptyEditor_ignoresBoundExerciseActivities() throws Exception {
        // Урок 734: пустой редактор, required=3, в активностях есть упражнение с вопросами.
        // actual=0, systemReady=false — Activity не влияют на readiness.
        insertExerciseActivity(lessonId, 1, insertExercise(userId), null, false);
        insertSnapshotActivity(lessonId, 2, userId);
        insertPlainActivity(lessonId, 3, false);

        mockMvc.perform(put("/api/v1/topics/{topicId}/lessons/{id}/readiness", topicId, lessonId)
                        .header("Authorization", bearer(adminToken))
                        .contentType("application/json")
                        .content("{\"minExercises\": 3}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requirements.minExercises").value(3))
                .andExpect(jsonPath("$.progress.exercises.required").value(3))
                .andExpect(jsonPath("$.progress.exercises.actual").value(0))
                .andExpect(jsonPath("$.progress.exercises.satisfied").value(false))
                .andExpect(jsonPath("$.systemReady").value(false));
    }

    @Test
    @DisplayName("repeated document load/parse keeps the same actual")
    void repeatedDocumentLoad_parseStable() throws Exception {
        insertDraftDocument(lessonId, 3, userId);

        for (int i = 0; i < 2; i++) {
            mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{id}/readiness", topicId, lessonId)
                            .header("Authorization", bearer(adminToken)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.progress.exercises.actual").value(3));
        }
    }

    @Test
    @DisplayName("second PUT updates the existing requirement (upsert)")
    void secondPutUpdatesRequirement() throws Exception {
        String url = "/api/v1/topics/{topicId}/lessons/{id}/readiness";
        mockMvc.perform(put(url, topicId, lessonId)
                        .header("Authorization", bearer(adminToken))
                        .contentType("application/json")
                        .content("{\"minExercises\": 5}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requirements.minExercises").value(5));

        mockMvc.perform(put(url, topicId, lessonId)
                        .header("Authorization", bearer(adminToken))
                        .contentType("application/json")
                        .content("{\"minExercises\": 2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requirements.minExercises").value(2))
                .andExpect(jsonPath("$.progress.exercises.required").value(2))
                .andExpect(jsonPath("$.progress.exercises.actual").value(0))
                .andExpect(jsonPath("$.progress.exercises.satisfied").value(false))
                .andExpect(jsonPath("$.systemReady").value(false));
    }

    @Test
    @DisplayName("PUT with -1 or 1001 is rejected with 400")
    void putOutOfRange_rejected() throws Exception {
        String url = "/api/v1/topics/{topicId}/lessons/{id}/readiness";
        mockMvc.perform(put(url, topicId, lessonId)
                        .header("Authorization", bearer(adminToken))
                        .contentType("application/json")
                        .content("{\"minExercises\": -1}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(put(url, topicId, lessonId)
                        .header("Authorization", bearer(adminToken))
                        .contentType("application/json")
                        .content("{\"minExercises\": 1001}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("student without LESSON_VIEW/LESSON_EDIT gets 403 on GET and PUT")
    void studentWithoutPermissions_forbidden() throws Exception {
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{id}/readiness", topicId, lessonId)
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/v1/topics/{topicId}/lessons/{id}/readiness", topicId, lessonId)
                        .header("Authorization", bearer(studentToken))
                        .contentType("application/json")
                        .content("{\"minExercises\": 5}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("wrong topicId scope is rejected with 404")
    void wrongTopicScope_notFound() throws Exception {
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{id}/readiness", otherTopicId, lessonId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("author confirm/unconfirm with wrong topicId scope is rejected with 404")
    void authorEndpoints_wrongTopicScope_notFound() throws Exception {
        String url = "/api/v1/topics/{topicId}/lessons/{id}/readiness/author";

        mockMvc.perform(put(url, otherTopicId, lessonId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete(url, otherTopicId, lessonId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isNotFound());
    }

    // ── Author readiness ──────────────────────────────────────────
    // NOT RUN in this phase (explicitly prohibited) — prepared for later execution.

    @Test
    @DisplayName("GET includes author defaults: authorReady=false, metadata null")
    void get_includesAuthorDefaults() throws Exception {
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{id}/readiness", topicId, lessonId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authorReady").value(false))
                .andExpect(jsonPath("$.authorConfirmedBy").value(nullValue()))
                .andExpect(jsonPath("$.authorConfirmedAt").value(nullValue()));
    }

    @Test
    @DisplayName("PUT author confirms with current user; repeated PUT is idempotent; DELETE clears")
    void authorConfirmUnconfirmLifecycle() throws Exception {
        String url = "/api/v1/topics/{topicId}/lessons/{id}/readiness/author";

        mockMvc.perform(put(url, topicId, lessonId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authorReady").value(true))
                .andExpect(jsonPath("$.authorConfirmedBy").value(userId.intValue()))
                .andExpect(jsonPath("$.authorConfirmedAt").exists());

        mockMvc.perform(put(url, topicId, lessonId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authorReady").value(true))
                .andExpect(jsonPath("$.authorConfirmedBy").value(userId.intValue()));

        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{id}/readiness", topicId, lessonId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authorReady").value(true))
                .andExpect(jsonPath("$.authorConfirmedBy").value(userId.intValue()));

        mockMvc.perform(delete(url, topicId, lessonId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authorReady").value(false))
                .andExpect(jsonPath("$.authorConfirmedBy").value(nullValue()))
                .andExpect(jsonPath("$.authorConfirmedAt").value(nullValue()));
    }

    @Test
    @DisplayName("authorReady=true is allowed while systemReady=false (layers independent)")
    void authorConfirmIndependentOfSystemReadiness() throws Exception {
        mockMvc.perform(put("/api/v1/topics/{topicId}/lessons/{id}/readiness", topicId, lessonId)
                        .header("Authorization", bearer(adminToken))
                        .contentType("application/json")
                        .content("{\"minExercises\": 5}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.systemReady").value(false));

        mockMvc.perform(put("/api/v1/topics/{topicId}/lessons/{id}/readiness/author", topicId, lessonId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.systemReady").value(false))
                .andExpect(jsonPath("$.authorReady").value(true));
    }

    @Test
    @DisplayName("student without LESSON_EDIT gets 403 on author confirm/unconfirm")
    void studentAuthorWrite_forbidden() throws Exception {
        String url = "/api/v1/topics/{topicId}/lessons/{id}/readiness/author";

        mockMvc.perform(put(url, topicId, lessonId)
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete(url, topicId, lessonId)
                        .header("Authorization", bearer(studentToken)))
                .andExpect(status().isForbidden());
    }

    // ── DB helpers ────────────────────────────────────────────────

    private String uniqueCode(String prefix) {
        return prefix + SEQ.incrementAndGet();
    }

    private Long getUserId(String email) {
        return ((Number) em.createNativeQuery("SELECT id FROM users WHERE email = :email")
                .setParameter("email", email).getSingleResult()).longValue();
    }

    private Long insertEducationSystem(Long userId) {
        String code = uniqueCode("ES-RD-").toUpperCase();
        em.createNativeQuery("""
                INSERT INTO education_system (code, name, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'Readiness Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code)
                .setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertProgram(Long esId, Long userId) {
        String title = "Readiness Program " + uniqueCode("");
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
        String code = uniqueCode("glrd");
        em.createNativeQuery("""
                INSERT INTO grade_level (code, name, level, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'Grade ' || :code, 1, 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code)
                .setParameter("esId", esId).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM grade_level WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSubjectType(Long esId, Long userId) {
        String code = uniqueCode("strd");
        String nameKey = "key.rd.type." + code;
        long order = SEQ.incrementAndGet();
        em.createNativeQuery("""
                INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
                VALUES (:code, :name, :nameKey, :order, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code).setParameter("name", "Readiness Type " + code)
                .setParameter("nameKey", nameKey).setParameter("order", order)
                .setParameter("esId", esId).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_type WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSubject(Long subjectTypeId) {
        String name = "Readiness Subject " + uniqueCode("");
        String nameKey = "key.rd.subject." + SEQ.incrementAndGet();
        em.createNativeQuery("""
                INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
                VALUES (:name, :nameKey, :typeId, 1, true, NOW(), NOW())
                """)
                .setParameter("name", name).setParameter("nameKey", nameKey).setParameter("typeId", subjectTypeId)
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
        String code = uniqueCode("t-rd-");
        em.createNativeQuery("""
                INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, visibility_scope, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:pgsId, :code, 'Readiness Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("pgsId", pgsId).setParameter("code", code).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM topic WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertLesson(Long topicId, Long userId) {
        String code = uniqueCode("l-rd-");
        em.createNativeQuery("""
                INSERT INTO lesson (topic_id, code, title, sort_order, status, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:topicId, :code, 'Readiness Lesson', 1, 'DRAFT', 1, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("topicId", topicId).setParameter("code", code).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM lesson WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertExercise(Long userId) {
        String code = uniqueCode("ex-rd-");
        em.createNativeQuery("""
                INSERT INTO exercise (code, title, exercise_type, status, usage_count, visibility_scope, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'Readiness Exercise', 'TASK', 'DRAFT', 0, 'PRIVATE', false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("code", code).setParameter("userId", userId)
                .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM exercise WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private void insertExerciseActivity(Long lessonId, int sortOrder, Long exerciseId,
                                        Long exerciseReferenceId, boolean deleted) {
        String code = uniqueCode("a-rd-");
        em.createNativeQuery("""
                INSERT INTO activity (lesson_id, code, title, activity_type, sort_order, exercise_id, exercise_reference_id, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:lessonId, :code, 'Readiness Activity', 'TASK', :sortOrder, :exerciseId, :exerciseReferenceId, :deleted, 0, 1, 1, NOW(), NOW())
                """)
                .setParameter("lessonId", lessonId).setParameter("code", code)
                .setParameter("sortOrder", sortOrder)
                .setParameter("exerciseId", exerciseId)
                .setParameter("exerciseReferenceId", exerciseReferenceId)
                .setParameter("deleted", deleted)
                .executeUpdate();
    }

    private void insertPlainActivity(Long lessonId, int sortOrder, boolean deleted) {
        insertExerciseActivity(lessonId, sortOrder, null, null, deleted);
    }

    private void insertSnapshotActivity(Long lessonId, int sortOrder, Long userId) {
        ensureExerciseReferencesTable();
        String activityCode = uniqueCode("a-rd-");
        em.createNativeQuery("""
                INSERT INTO activity (lesson_id, code, title, activity_type, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:lessonId, :code, 'Readiness Snapshot Activity', 'TASK', :sortOrder, false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("lessonId", lessonId).setParameter("code", activityCode)
                .setParameter("sortOrder", sortOrder).setParameter("userId", userId)
                .executeUpdate();
        Long activityId = ((Number) em.createNativeQuery("SELECT id FROM activity WHERE code = :code")
                .setParameter("code", activityCode).getSingleResult()).longValue();

        Long exerciseId = insertExercise(userId);
        em.createNativeQuery("""
                INSERT INTO exercise_references (original_exercise_id, activity_id, snapshot_schema_version, snapshot, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:exerciseId, :activityId, 1, '{\"title\": \"Readiness Snapshot\"}', false, 0, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("exerciseId", exerciseId).setParameter("activityId", activityId)
                .setParameter("userId", userId)
                .executeUpdate();
        Long referenceId = ((Number) em.createNativeQuery(
                "SELECT id FROM exercise_references WHERE activity_id = :activityId")
                .setParameter("activityId", activityId).getSingleResult()).longValue();

        em.createNativeQuery("UPDATE activity SET exercise_reference_id = :refId WHERE id = :activityId")
                .setParameter("refId", referenceId).setParameter("activityId", activityId)
                .executeUpdate();
    }

    /**
     * Активный черновик урока: N блоков {@code QUESTION_REFERENCE} верхнего уровня
     * + посторонние блоки/вложенные упоминания типа, которые не должны считаться.
     */
    private void insertDraftDocument(Long lessonId, int questionRefCount, Long userId) {
        StringBuilder blocks = new StringBuilder();
        blocks.append("{\"type\":\"TEXT\",\"data\":{\"children\":[{\"type\":\"text\",\"text\":\"hi\"}]}}");
        for (int i = 0; i < questionRefCount; i++) {
            blocks.append(",{\"type\":\"QUESTION_REFERENCE\",\"data\":{\"activityId\":1,\"questionId\":\"q")
                    .append(i).append("\"}}");
        }
        // вложенное упоминание типа — не должно попадать в actual
        blocks.append(",{\"type\":\"CALLOUT\",\"data\":{\"type\":\"QUESTION_REFERENCE\"}}");
        String content = "{\"schemaVersion\":1,\"blocks\":[" + blocks + "]}";
        insertLessonDocument(lessonId, content, "DRAFT", userId);
    }

    private void insertDraftDocumentWithRepeatedAndBrokenRefs(Long lessonId, Long userId) {
        String content = "{\"schemaVersion\":1,\"blocks\":["
                + "{\"type\":\"QUESTION_REFERENCE\",\"data\":{\"activityId\":1,\"questionId\":\"same\"}},"
                + "{\"type\":\"QUESTION_REFERENCE\",\"data\":{\"activityId\":1,\"questionId\":\"same\"}},"
                + "{\"type\":\"QUESTION_REFERENCE\",\"data\":{\"activityId\":1,\"questionId\":\"deleted-question-id\"}}"
                + "]}";
        insertLessonDocument(lessonId, content, "DRAFT", userId);
    }

    private void insertLessonDocument(Long lessonId, String contentJson, String status, Long userId) {
        try {
            var lesson = em.find(ru.ildar.schoolpoint.education.domain.model.Lesson.class, lessonId);
            var content = objectMapper.readTree(contentJson);
            var document = new ru.ildar.schoolpoint.education.domain.model.LessonDocument(
                    lesson, 1, 1,
                    ru.ildar.schoolpoint.education.domain.model.LessonDocumentStatus.valueOf(status),
                    content, userId);
            em.persist(document);
            em.flush();
        } catch (Exception e) {
            throw new IllegalStateException("Cannot insert lesson document: " + e.getMessage(), e);
        }
    }

    /**
     * H2 (test profile) cannot create {@code exercise_references}: Hibernate emits
     * {@code snapshot jsonb}, which H2 does not understand, so schema export skips
     * the table. Production PostgreSQL (Flyway V174) is unaffected. This helper
     * creates an H2-compatible equivalent for the snapshot-path coverage only.
     */
    private void ensureExerciseReferencesTable() {
        em.createNativeQuery("""
                CREATE TABLE IF NOT EXISTS exercise_references (
                    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                    original_exercise_id BIGINT,
                    activity_id BIGINT NOT NULL UNIQUE,
                    captured_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
                    snapshot_schema_version INTEGER NOT NULL DEFAULT 1,
                    snapshot JSON NOT NULL,
                    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
                    created_by BIGINT NOT NULL,
                    updated_by BIGINT NOT NULL,
                    version BIGINT NOT NULL DEFAULT 0,
                    deleted_at TIMESTAMP WITH TIME ZONE,
                    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
                    CONSTRAINT fk_er_activity_test FOREIGN KEY (activity_id) REFERENCES activity(id)
                )
                """).executeUpdate();
    }

    private String bearer(String token) {
        return identityTestHelper.bearer(token);
    }
}
