package ru.ildar.schoolpoint.education.integration;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.EntityManager;
import org.springframework.test.web.servlet.MvcResult;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration test for ExerciseReference Snapshot V2 creation and replacement
 * via ordinary Activity flow (POST/PATCH /api/v1/lessons/{lessonId}/activities).
 *
 * <p>Verifies:
 * <ul>
 *   <li>Creating Activity with exerciseId produces ExerciseReference with snapshot_schema_version = 2</li>
 *   <li>Snapshot JSONB contains V2 structure: questions[].tasks[] with per-task options</li>
 *   <li>Replacing exerciseId soft-deletes old ExerciseReference and creates new V2 snapshot</li>
 * </ul>
 */
@DisplayName("ExerciseReference Snapshot V2 via Activity flow")
class ExerciseReferenceSnapshotV2IntegrationTest extends BaseIntegrationTest {

    private static final String ADMIN_EMAIL = "ex-ref-v2-admin@test.com";
    private static final String ADMIN_PASSWORD = "admin123";

    private static final java.util.concurrent.atomic.AtomicLong SEQ =
            new java.util.concurrent.atomic.AtomicLong();

    private String adminToken;
    private Long userId;
    private Long topicId;
    private Long lessonId;

    @PersistenceContext
    private EntityManager em;

    @BeforeEach
    void setUp() throws Exception {
        long n = SEQ.incrementAndGet();

        // Create user if not exists (idempotent) BEFORE login
        userId = getUserIdOrCreate(ADMIN_EMAIL, ADMIN_PASSWORD, RoleCode.CONTENT_MANAGER, n);

        // Now login - user exists
        adminToken = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);

        // Build minimal curriculum hierarchy via SQL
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

    // ──────────────────────────────────────────────────────────────────────
    // Scenario 1: Create Activity with Exercise → ExerciseReference V2
    // ──────────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Create Activity with Exercise: ExerciseReference created with V2 snapshot")
    void createActivityWithExercise_createsExerciseReferenceWithV2Snapshot() throws Exception {
        // 1. Create Exercise with Question, Task, Options via SQL
        Long exerciseId = createExerciseWithQuestionTaskOptions(userId);

        // 2. Create Activity via API with exerciseId
        String activityCode = createActivityViaApi(lessonId, exerciseId);

        // 3. Find the created Activity ID
        Long activityId = getActivityIdByCode(activityCode);

        // 4. Verify ExerciseReference exists with V2 snapshot
        assertExerciseReferenceV2(activityId, exerciseId);
    }

    // ──────────────────────────────────────────────────────────────────────
    // Scenario 2: Replace Exercise in Activity → new V2 snapshot, old soft-deleted
    // ──────────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Replace Exercise in Activity: old ExerciseReference soft-deleted, new V2 created")
    void replaceExerciseInActivity_softDeletesOldAndCreatesNewV2Snapshot() throws Exception {
        // 1. Create first Exercise with its own Question/Task/Options
        Long exerciseId1 = createExerciseWithQuestionTaskOptions(userId);

        // 2. Create Activity with first Exercise
        String activityCode = createActivityViaApi(lessonId, exerciseId1);
        Long activityId = getActivityIdByCode(activityCode);

        // 3. Verify first V2 snapshot
        Long firstRefId = assertExerciseReferenceV2(activityId, exerciseId1);

        // 4. Create second Exercise with DIFFERENT Question/Task/Options
        Long exerciseId2 = createSecondExerciseWithDifferentContent(userId);

        // 5. Update Activity to point to second Exercise (PATCH)
        updateActivityExerciseViaApi(lessonId, activityId, exerciseId2);

        // 6. Verify old ExerciseReference is soft-deleted
        assertExerciseReferenceSoftDeleted(firstRefId);

        // 7. Verify new ExerciseReference with V2 snapshot for new Exercise
        Long newRefId = assertExerciseReferenceV2(activityId, exerciseId2);
        assertThat(newRefId).isNotEqualTo(firstRefId);

        // 8. Verify new snapshot contains new Exercise's data (different content)
        assertSnapshotContainsNewExerciseContent(newRefId, exerciseId2);

        // 9. Runtime read must use the active Snapshot Reference, not original_exercise_id.
        mockMvc.perform(get("/api/v1/lessons/{lessonId}/activities/{activityId}", lessonId, activityId)
                        .header("Authorization", identityTestHelper.bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.exerciseReferenceId").value(newRefId))
                .andExpect(jsonPath("$.exerciseId").value(exerciseId2))
                .andExpect(jsonPath("$.exerciseTitle").value("V2 Second Exercise"))
                .andExpect(jsonPath("$.questionCount").value(1))
                .andExpect(jsonPath("$.questionTypes[0]").value("MULTIPLE_CHOICE"));
    }

    // ──────────────────────────────────────────────────────────────────────
    // Scenario 3: Source Exercise changes → stored V2 snapshot stays frozen
    // ──────────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Source Exercise changes: stored V2 snapshot remains unchanged")
    void changeSourceExercise_storedV2SnapshotRemainsUnchanged() throws Exception {
        // 1. Create Exercise with Question/Task/Options and attach it to an Activity
        Long exerciseId = createExerciseWithQuestionTaskOptions(userId);
        String activityCode = createActivityViaApi(lessonId, exerciseId);
        Long activityId = getActivityIdByCode(activityCode);
        Long refId = assertExerciseReferenceV2(activityId, exerciseId);

        // 2. Read the stored JSONB snapshot directly from the database
        String snapshotBefore = readSnapshotJson(refId);
        assertThat(snapshotBefore).contains("What is 2+2?");

        // 3. Modify the SOURCE Exercise in the database (not just an in-memory entity)
        String changedQuestionText = "Changed question text after snapshot";
        String changedTaskContent = "Changed task content after snapshot";

        em.createNativeQuery("""
            UPDATE question_version
               SET question_text = :newText,
                   explanation = :newExplanation
             WHERE question_id IN (
                   SELECT id FROM question WHERE exercise_id = :exerciseId
             )
            """)
                .setParameter("newText", changedQuestionText)
                .setParameter("newExplanation", "Changed explanation")
                .setParameter("exerciseId", exerciseId)
                .executeUpdate();

        em.createNativeQuery("""
            UPDATE task
               SET content = :newContent,
                   general_explanation = :newExplanation
             WHERE position = 1
               AND question_version_id IN (
                   SELECT qv.id FROM question_version qv
                     JOIN question q ON q.id = qv.question_id
                    WHERE q.exercise_id = :exerciseId
               )
            """)
                .setParameter("newContent", changedTaskContent)
                .setParameter("newExplanation", "Changed task explanation")
                .setParameter("exerciseId", exerciseId)
                .executeUpdate();
        em.flush();

        // 4. Confirm the source data really changed in the database
        String updatedQuestionText = (String) em.createNativeQuery("""
            SELECT qv.question_text
              FROM question_version qv
              JOIN question q ON q.id = qv.question_id
             WHERE q.exercise_id = :exerciseId
            """)
                .setParameter("exerciseId", exerciseId)
                .getSingleResult();
        assertThat(updatedQuestionText).isEqualTo(changedQuestionText);

        String updatedTaskContent = (String) em.createNativeQuery("""
            SELECT t.content
              FROM task t
              JOIN question_version qv ON qv.id = t.question_version_id
              JOIN question q ON q.id = qv.question_id
             WHERE t.position = 1 AND q.exercise_id = :exerciseId
            """)
                .setParameter("exerciseId", exerciseId)
                .getSingleResult();
        assertThat(updatedTaskContent).isEqualTo(changedTaskContent);

        // 5. Re-read the same stored JSONB snapshot and compare it with the original
        String snapshotAfter = readSnapshotJson(refId);
        assertThat(snapshotAfter).isEqualTo(snapshotBefore);
    }

    // ──────────────────────────────────────────────────────────────────────
    // Helper methods: SQL data setup
    // ──────────────────────────────────────────────────────────────────────

    /**
     * Creates an Exercise with:
     * - 1 Question (PUBLISHED version)
     * - 2 Tasks (SINGLE_CHOICE, SHORT_TEXT)
     * - Options for choice Task
     */
    private Long createExerciseWithQuestionTaskOptions(Long userId) {
        String exCode = uniqueCode("ex-v2-");

        // Exercise
        em.createNativeQuery("""
            INSERT INTO exercise (code, title, exercise_type, status, base_points, estimated_time_minutes,
                                  subject_id, topic_id, school_id, usage_count, visibility_scope,
                                  is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'V2 Test Exercise', 'TASK', 'PUBLISHED', 10, 30,
                    (SELECT id FROM subject_dictionary LIMIT 1),
                    (SELECT id FROM topic LIMIT 1),
                    (SELECT id FROM schools LIMIT 1), 0, 'PUBLIC', false, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("code", exCode).setParameter("userId", userId)
            .executeUpdate();

        Long exerciseId = ((Number) em.createNativeQuery("SELECT id FROM exercise WHERE code = :code")
                .setParameter("code", exCode).getSingleResult()).longValue();

        // Question
        UUID questionId = UUID.randomUUID();
        em.createNativeQuery("""
            INSERT INTO question (id, exercise_id, current_version, published_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:qid, :exId, 1, 1, false, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("qid", questionId).setParameter("exId", exerciseId).setParameter("userId", userId)
            .executeUpdate();

        // Question Version (PUBLISHED)
        UUID versionId = UUID.randomUUID();
        em.createNativeQuery("""
            INSERT INTO question_version (id, question_id, version_number, title, question_text, question_type,
                                          difficulty_level, points, status, content_scope, content_json, explanation, version)
            VALUES (:vid, :qid, 1, 'V2 Question 1', 'What is 2+2?', 'SINGLE_CHOICE',
                    3, 10, 'PUBLISHED', 'PRIVATE', NULL, 'Basic arithmetic', 0)
            """)
            .setParameter("vid", versionId).setParameter("qid", questionId)
            .executeUpdate();

        // Task 1: SINGLE_CHOICE (position=1)
        UUID task1Id = UUID.randomUUID();
        em.createNativeQuery("""
            INSERT INTO task (id, question_version_id, position, task_type, content, content_json,
                              general_explanation, step_by_step_solution, version, created_at, updated_at)
            VALUES (:tid, :vid, 1, 'SINGLE_CHOICE', 'What is 2+2?', NULL,
                    'Basic arithmetic', 'Step by step solution', 0, NOW(), NOW())
            """)
            .setParameter("tid", task1Id).setParameter("vid", versionId)
            .executeUpdate();

        // Options for Task 1
        UUID opt1Id = UUID.randomUUID();
        UUID opt2Id = UUID.randomUUID();
        em.createNativeQuery("""
            INSERT INTO question_option (id, question_version_id, task_id, text, is_correct, order_number, version, created_at)
            VALUES (:oid, :vid, :tid, '4', true, 1, 0, NOW())
            """)
            .setParameter("oid", opt1Id).setParameter("vid", versionId).setParameter("tid", task1Id)
            .executeUpdate();
        em.createNativeQuery("""
            INSERT INTO question_option (id, question_version_id, task_id, text, is_correct, order_number, version, created_at)
            VALUES (:oid, :vid, :tid, '5', false, 2, 0, NOW())
            """)
            .setParameter("oid", opt2Id).setParameter("vid", versionId).setParameter("tid", task1Id)
            .executeUpdate();

        // Task 2: SHORT_TEXT (position=2)
        UUID task2Id = UUID.randomUUID();
        em.createNativeQuery("""
            INSERT INTO task (id, question_version_id, position, task_type, content, content_json,
                              general_explanation, step_by_step_solution, version, created_at, updated_at)
            VALUES (:tid, :vid, 2, 'SHORT_TEXT', 'Solve for x', NULL,
                    'Linear equation', 'Subtract from both sides', 0, NOW(), NOW())
            """)
            .setParameter("tid", task2Id).setParameter("vid", versionId)
            .executeUpdate();

        return exerciseId;
    }

    /**
     * Creates a second Exercise with DIFFERENT content for replacement test.
     */
    private Long createSecondExerciseWithDifferentContent(Long userId) {
        String exCode = uniqueCode("ex-v2-2-");

        em.createNativeQuery("""
            INSERT INTO exercise (code, title, exercise_type, status, base_points, estimated_time_minutes,
                                  subject_id, topic_id, school_id, usage_count, visibility_scope,
                                  is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'V2 Second Exercise', 'TASK', 'PUBLISHED', 15, 45,
                    (SELECT id FROM subject_dictionary LIMIT 1),
                    (SELECT id FROM topic LIMIT 1),
                    (SELECT id FROM schools LIMIT 1), 0, 'PUBLIC', false, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("code", exCode).setParameter("userId", userId)
            .executeUpdate();

        Long exerciseId = ((Number) em.createNativeQuery("SELECT id FROM exercise WHERE code = :code")
                .setParameter("code", exCode).getSingleResult()).longValue();

        // Question with different text
        UUID questionId = UUID.randomUUID();
        em.createNativeQuery("""
            INSERT INTO question (id, exercise_id, current_version, published_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:qid, :exId, 1, 1, false, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("qid", questionId).setParameter("exId", exerciseId).setParameter("userId", userId)
            .executeUpdate();

        // Question Version
        UUID versionId = UUID.randomUUID();
        em.createNativeQuery("""
            INSERT INTO question_version (id, question_id, version_number, title, question_text, question_type,
                                          difficulty_level, points, status, content_scope, content_json, explanation, version)
            VALUES (:vid, :qid, 1, 'Second Question', 'What is 3*3?', 'MULTIPLE_CHOICE',
                    4, 15, 'PUBLISHED', 'PRIVATE', NULL, 'Multiplication basics', 0)
            """)
            .setParameter("vid", versionId).setParameter("qid", questionId)
            .executeUpdate();

        // Task: MULTIPLE_CHOICE
        UUID taskId = UUID.randomUUID();
        em.createNativeQuery("""
            INSERT INTO task (id, question_version_id, position, task_type, content, content_json,
                              general_explanation, step_by_step_solution, version, created_at, updated_at)
            VALUES (:tid, :vid, 1, 'MULTIPLE_CHOICE', 'What is 3*3?', NULL,
                    'Multiplication basics', 'Multiply numbers', 0, NOW(), NOW())
            """)
            .setParameter("tid", taskId).setParameter("vid", versionId)
            .executeUpdate();

        // Options
        UUID opt1Id = UUID.randomUUID();
        UUID opt2Id = UUID.randomUUID();
        UUID opt3Id = UUID.randomUUID();
        em.createNativeQuery("""
            INSERT INTO question_option (id, question_version_id, task_id, text, is_correct, order_number, version, created_at)
            VALUES (:oid, :vid, :tid, '9', true, 1, 0, NOW())
            """)
            .setParameter("oid", opt1Id).setParameter("vid", versionId).setParameter("tid", taskId)
            .executeUpdate();
        em.createNativeQuery("""
            INSERT INTO question_option (id, question_version_id, task_id, text, is_correct, order_number, version, created_at)
            VALUES (:oid, :vid, :tid, '6', false, 2, 0, NOW())
            """)
            .setParameter("oid", opt2Id).setParameter("vid", versionId).setParameter("tid", taskId)
            .executeUpdate();
        em.createNativeQuery("""
            INSERT INTO question_option (id, question_version_id, task_id, text, is_correct, order_number, version, created_at)
            VALUES (:oid, :vid, :tid, '12', false, 3, 0, NOW())
            """)
            .setParameter("oid", opt3Id).setParameter("vid", versionId).setParameter("tid", taskId)
            .executeUpdate();

        return exerciseId;
    }

    // ──────────────────────────────────────────────────────────────────────
    // Helper methods: API calls & assertions
    // ──────────────────────────────────────────────────────────────────────

    private String createActivityViaApi(Long lessonId, Long exerciseId) throws Exception {
        String requestJson = objectMapper.writeValueAsString(java.util.Map.of(
                "title", "Test Activity",
                "description", "Activity with V2 snapshot",
                "activityType", "TASK",
                "difficulty", "EASY",
                "basePoints", 10,
                "exerciseId", exerciseId
        ));

        MvcResult result = mockMvc.perform(post("/api/v1/lessons/{lessonId}/activities", lessonId)
                        .header("Authorization", identityTestHelper.bearer(adminToken))
                        .contentType("application/json")
                        .content(requestJson))
                .andExpect(status().isCreated())
                .andReturn();

        String responseBody = result.getResponse().getContentAsString();
        JsonNode response = objectMapper.readTree(responseBody);
        return response.get("code").asText();
    }

    private void updateActivityExerciseViaApi(Long lessonId, Long activityId, Long newExerciseId) throws Exception {
        String requestJson = objectMapper.writeValueAsString(java.util.Map.of(
                "exerciseId", newExerciseId
        ));

        MvcResult result = mockMvc.perform(patch("/api/v1/lessons/{lessonId}/activities/{id}", lessonId, activityId)
                        .header("Authorization", identityTestHelper.bearer(adminToken))
                        .contentType("application/json")
                        .content(requestJson))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode response = objectMapper.readTree(result.getResponse().getContentAsString());
        assertThat(response.get("exerciseId").asLong()).isEqualTo(newExerciseId);
    }

    private Long getActivityIdByCode(String code) {
        return ((Number) em.createNativeQuery("SELECT id FROM activity WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    /**
     * Asserts ExerciseReference exists with V2 snapshot for given activity/exercise.
     * Returns the ExerciseReference ID.
     */
    private Long assertExerciseReferenceV2(Long activityId, Long expectedExerciseId) throws Exception {
        // Check exercise_references table
        var refRow = em.createNativeQuery("""
            SELECT id, original_exercise_id, snapshot_schema_version, snapshot
            FROM exercise_references
            WHERE activity_id = :activityId AND is_deleted = false
            """)
                .setParameter("activityId", activityId)
                .getResultList();

        assertThat(refRow).hasSize(1);
        Object[] row = (Object[]) refRow.get(0);

        Long refId = ((Number) row[0]).longValue();
        Long originalExerciseId = ((Number) row[1]).longValue();
        Integer schemaVersion = ((Number) row[2]).intValue();
        String snapshotJson = (String) row[3];

        assertThat(originalExerciseId).isEqualTo(expectedExerciseId);
        assertThat(schemaVersion).isEqualTo(2); // V2!

        // Parse and verify V2 structure
        JsonNode snapshot = objectMapper.readTree(snapshotJson);
        assertThat(snapshot.get("schemaVersion").asInt()).isEqualTo(2);
        assertThat(snapshot.get("exerciseId").asLong()).isEqualTo(expectedExerciseId);

        // Verify questions array exists
        JsonNode questions = snapshot.get("questions");
        assertThat(questions.isArray()).isTrue();
        assertThat(questions.size()).isGreaterThan(0);

        // Verify V2 structure: questions[].tasks[] with per-task options
        JsonNode firstQuestion = questions.get(0);
        assertThat(firstQuestion.get("id")).isNotNull();
        assertThat(firstQuestion.get("title").asText()).contains("Question");

        JsonNode tasks = firstQuestion.get("tasks");
        assertThat(tasks.isArray()).isTrue();
        assertThat(tasks.size()).isGreaterThan(0);

        // Verify first task structure
        JsonNode firstTask = tasks.get(0);
        assertThat(firstTask.get("id")).isNotNull();
        assertThat(firstTask.get("position").asInt()).isEqualTo(1);
        assertThat(firstTask.get("taskType")).isNotNull();
        assertThat(firstTask.get("content")).isNotNull();
        assertThat(firstTask.get("generalExplanation")).isNotNull();
        assertThat(firstTask.get("stepByStepSolution")).isNotNull();

        // Verify task has options
        JsonNode taskOptions = firstTask.get("options");
        assertThat(taskOptions.isArray()).isTrue();
        assertThat(taskOptions.size()).isGreaterThan(0);

        // Verify option structure
        JsonNode firstOption = taskOptions.get(0);
        assertThat(firstOption.get("id")).isNotNull();
        assertThat(firstOption.get("text")).isNotNull();
        assertThat(firstOption.get("isCorrect")).isNotNull();
        assertThat(firstOption.get("orderNumber").asInt()).isGreaterThan(0);

        // Verify V1-compat options on question level also present
        JsonNode questionOptions = firstQuestion.get("options");
        assertThat(questionOptions.isArray()).isTrue();

        return refId;
    }

    private void assertExerciseReferenceSoftDeleted(Long refId) {
        var row = em.createNativeQuery("SELECT is_deleted FROM exercise_references WHERE id = :id")
                .setParameter("id", refId).getSingleResult();
        assertThat(((Boolean) row)).isTrue();
    }

    private void assertSnapshotContainsNewExerciseContent(Long refId, Long expectedExerciseId) throws Exception {
        String snapshotJson = (String) em.createNativeQuery("SELECT snapshot FROM exercise_references WHERE id = :id")
                .setParameter("id", refId).getSingleResult();

        JsonNode snapshot = objectMapper.readTree(snapshotJson);
        assertThat(snapshot.get("schemaVersion").asInt()).isEqualTo(2);
        assertThat(snapshot.get("exerciseId").asLong()).isEqualTo(expectedExerciseId);

        // Verify different content (Second Exercise has "Second Question" and MULTIPLE_CHOICE)
        JsonNode firstQuestion = snapshot.get("questions").get(0);
        assertThat(firstQuestion.get("title").asText()).contains("Second Question");

        JsonNode firstTask = firstQuestion.get("tasks").get(0);
        assertThat(firstTask.get("taskType").asText()).isEqualTo("MULTIPLE_CHOICE");

        JsonNode taskOptions = firstTask.get("options");
        assertThat(taskOptions.size()).isEqualTo(3);
        assertThat(taskOptions.get(0).get("text").asText()).isEqualTo("9");
        assertThat(taskOptions.get(0).get("isCorrect").asBoolean()).isTrue();
    }

    private String readSnapshotJson(Long refId) {
        return (String) em.createNativeQuery("SELECT snapshot FROM exercise_references WHERE id = :id")
                .setParameter("id", refId)
                .getSingleResult();
    }

    private Long getUserIdOrCreate(String email, String password, RoleCode role, long n) {
        var userOpt = userRepository.findNonDeletedByUsername(email.replace("@test.com", ""));
        if (userOpt.isPresent()) {
            return userOpt.get().getId();
        }
        testUserFactory.createUserWithEmailAndUsername(email, email.replace("@test.com", ""), password, "Test User " + n, role);
        return userRepository.findNonDeletedByUsername(email.replace("@test.com", "")).orElseThrow().getId();
    }

    private Long getUserId(String email) {
        return userRepository.findNonDeletedByUsername(email.replace("@test.com", "")).orElseThrow().getId();
    }

    // ──────────────────────────────────────────────────────────────────────
    // SQL helpers (copied/adapted from LessonReadinessIntegrationTest)
    // ──────────────────────────────────────────────────────────────────────

    private String uniqueCode(String prefix) {
        return prefix + SEQ.incrementAndGet();
    }

    private Long insertEducationSystem(Long userId) {
        String code = "ES-" + uniqueCode("");
        em.createNativeQuery("""
            INSERT INTO education_system (code, name, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'V2 Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
            """).setParameter("code", code).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSubjectType(Long esId, Long userId) {
        String code = "ST-" + uniqueCode("");
        em.createNativeQuery("""
            INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'V2 Test Type', 'key.v2.test.type', 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
            """).setParameter("code", code).setParameter("esId", esId).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_type WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSubject(Long subjectTypeId) {
        String name = "V2 Subject " + uniqueCode("");
        em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (:name, 'key.v2.subject', :typeId, 1, true, NOW(), NOW())
            """).setParameter("name", name).setParameter("typeId", subjectTypeId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_dictionary WHERE name = :name AND subject_type_id = :typeId")
                .setParameter("name", name).setParameter("typeId", subjectTypeId).getSingleResult()).longValue();
    }

    private Long insertProgram(Long esId, Long userId) {
        String title = "V2 Program " + uniqueCode("");
        em.createNativeQuery("""
            INSERT INTO education_program (education_system_id, title, current_version, is_archived, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:esId, :title, 1, false, false, 0, :userId, :userId, NOW(), NOW())
            """).setParameter("esId", esId).setParameter("title", title).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_program WHERE title = :title AND education_system_id = :esId")
                .setParameter("title", title).setParameter("esId", esId).getSingleResult()).longValue();
    }

    private Long insertGradeLevel(Long esId, Long userId) {
        String code = "GL-" + uniqueCode("");
        em.createNativeQuery("""
            INSERT INTO grade_level (code, name, level, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'Grade V2', 1, 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
            """).setParameter("code", code).setParameter("esId", esId).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM grade_level WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private void insertProgramGrade(Long programId, Long gradeLevelId, Long userId) {
        em.createNativeQuery("""
            INSERT INTO program_grade (program_id, grade_level_id, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:programId, :gradeLevelId, 1, false, 0, :userId, :userId, NOW(), NOW())
            """).setParameter("programId", programId).setParameter("gradeLevelId", gradeLevelId).setParameter("userId", userId).executeUpdate();
    }

    private Long insertProgramGradeSubject(Long programId, Long subjectId, Long gradeLevelId, Long userId) {
        Long pgId = ((Number) em.createNativeQuery("SELECT id FROM program_grade WHERE program_id = :programId AND grade_level_id = :gradeLevelId")
                .setParameter("programId", programId).setParameter("gradeLevelId", gradeLevelId).getSingleResult()).longValue();
        em.createNativeQuery("""
            INSERT INTO program_grade_subject (program_grade_id, subject_id, sort_order, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:pgId, :subjectId, 1, true, false, 0, :userId, :userId, NOW(), NOW())
            """).setParameter("pgId", pgId).setParameter("subjectId", subjectId).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM program_grade_subject WHERE program_grade_id = :pgId AND subject_id = :subjectId")
                .setParameter("pgId", pgId).setParameter("subjectId", subjectId).getSingleResult()).longValue();
    }

    private Long insertTopic(Long pgsId, Long userId) {
        String code = "TOP-" + uniqueCode("");
        em.createNativeQuery("""
            INSERT INTO topic (program_grade_subject_id, code, title, description, sort_order, estimated_hours, visibility_scope, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:pgsId, :code, 'V2 Topic', 'Desc', 1, 1, 'PUBLIC', false, 0, :userId, :userId, NOW(), NOW())
            """).setParameter("pgsId", pgsId).setParameter("code", code).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM topic WHERE code = :code AND program_grade_subject_id = :pgsId")
                .setParameter("code", code).setParameter("pgsId", pgsId).getSingleResult()).longValue();
    }

    private Long insertLesson(Long topicId, Long userId) {
        String code = "LES-" + uniqueCode("");
        em.createNativeQuery("""
            INSERT INTO lesson (topic_id, code, title, description, sort_order, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:topicId, :code, 'V2 Lesson', 'Desc', 1, 1, false, 0, :userId, :userId, NOW(), NOW())
            """).setParameter("topicId", topicId).setParameter("code", code).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM lesson WHERE code = :code AND topic_id = :topicId")
                .setParameter("code", code).setParameter("topicId", topicId).getSingleResult()).longValue();
    }

    private String bearer(String token) {
        return "Bearer " + token;
    }
}
