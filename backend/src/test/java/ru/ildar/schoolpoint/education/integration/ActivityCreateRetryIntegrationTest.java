package ru.ildar.schoolpoint.education.integration;

import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityResponse;
import ru.ildar.schoolpoint.education.application.service.ActivityService;
import ru.ildar.schoolpoint.support.TestOutboxConfig;
import ru.ildar.schoolpoint.support.TestSupportConfig;
import ru.ildar.schoolpoint.support.TestUserFactory;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Интеграционный тест retry loop для {@link ActivityService#create}.
 * <p>
 * Проверяет полный flow на реальной PostgreSQL:
 * <ol>
 *   <li>Создаёт Lesson и первую Activity (sortOrder=1).</li>
 *   <li>Вызывает {@code create} для второй Activity.</li>
 *   <li>Первая попыткаollision с {@code uk_activity_lesson_sort} → rollback.</li>
 *   <li>Вторая попытка пересчитывает {@code MAX(sort_order)+1} → sortOrder=2 → commit.</li>
 * </ol>
 * <p>
 * Не использует Mockito для database transaction behavior.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.main.allow-bean-definition-overriding=true")
@Import({TestSupportConfig.class, TestOutboxConfig.class})
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@DisplayName("ActivityService.create: retry loop integration")
class ActivityCreateRetryIntegrationTest {

    @Autowired private ActivityService activityService;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private TestUserFactory testUserFactory;

    private Long userId;
    private Long lessonId;

    @BeforeAll
    void setUpHierarchy() {
        try { jdbc.execute("CREATE SEQUENCE IF NOT EXISTS activity_code_seq START WITH 1 INCREMENT BY 1"); }
        catch (Exception ignored) {}

        UserEntity admin = testUserFactory.createSystemAdmin("retry-coll@test.com", "admin123");
        userId = admin.getId();

        String ts = String.valueOf(System.nanoTime()).substring(7);
        String esCode = "ES-RC" + ts;
        jdbc.update("""
            INSERT INTO education_system (code, name, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (?, 'Retry Coll ES', true, false, 0, ?, ?, NOW(), NOW())
            """, esCode, userId, userId);
        Long esId = jdbc.queryForObject("SELECT id FROM education_system WHERE code = ?", Long.class, esCode);

        String programTitle = "Retry Coll P " + ts;
        jdbc.update("""
            INSERT INTO education_program (education_system_id, title, current_version, is_archived, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, 1, false, false, 0, ?, ?, NOW(), NOW())
            """, esId, programTitle, userId, userId);
        Long programId = jdbc.queryForObject("SELECT id FROM education_program WHERE title = ?", Long.class, programTitle);

        String glCode = "GL-RC" + ts;
        jdbc.update("""
            INSERT INTO grade_level (code, name, level, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (?, 'Grade RC', 1, 1, true, false, 0, ?, ?, ?, NOW(), NOW())
            """, glCode, esId, userId, userId);
        Long glId = jdbc.queryForObject("SELECT id FROM grade_level WHERE code = ?", Long.class, glCode);

        String stCode = "ST-RC" + ts;
        jdbc.update("""
            INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (?, 'RC Type', ?, 1, true, false, 0, ?, ?, ?, NOW(), NOW())
            """, stCode, "key." + stCode, esId, userId, userId);
        Long stId = jdbc.queryForObject("SELECT id FROM subject_type WHERE code = ?", Long.class, stCode);

        String subjectName = "RC Subj " + ts;
        jdbc.update("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (?, ?, ?, 1, true, NOW(), NOW())
            """, subjectName, "key." + stCode, stId);
        Long subjectId = jdbc.queryForObject("SELECT id FROM subject_dictionary WHERE name = ?", Long.class, subjectName);

        jdbc.update("""
            INSERT INTO program_grade (program_id, grade_level_id, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, 1, false, 0, ?, ?, NOW(), NOW())
            """, programId, glId, userId, userId);
        Long pgId = jdbc.queryForObject("SELECT id FROM program_grade WHERE program_id = ? AND grade_level_id = ?", Long.class, programId, glId);

        jdbc.update("""
            INSERT INTO program_grade_subject (program_grade_id, subject_id, sort_order, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, 1, true, false, 0, ?, ?, NOW(), NOW())
            """, pgId, subjectId, userId, userId);
        Long pgsId = jdbc.queryForObject("SELECT id FROM program_grade_subject WHERE program_grade_id = ? AND subject_id = ?", Long.class, pgId, subjectId);

        String topicCode = "T-RC" + ts;
        jdbc.update("""
            INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, visibility_scope, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, 'RC Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, ?, ?, NOW(), NOW())
            """, pgsId, topicCode, userId, userId);
        Long topicId = jdbc.queryForObject("SELECT id FROM topic WHERE code = ?", Long.class, topicCode);

        String lessonCode = "L-RC" + ts;
        jdbc.update("""
            INSERT INTO lesson (topic_id, code, title, sort_order, status, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, 'RC Lesson', 1, 'DRAFT', 1, false, 0, ?, ?, NOW(), NOW())
            """, topicId, lessonCode, userId, userId);
        lessonId = jdbc.queryForObject("SELECT id FROM lesson WHERE code = ?", Long.class, lessonCode);
    }

    private ActivityCreateRequest request() {
        return new ActivityCreateRequest(
                "Retry INT Activity", "desc", "TASK",
                null, null, null, "EASY", 10, null
        );
    }

    @BeforeEach
    void cleanActivities() {
        jdbc.update("DELETE FROM activity WHERE lesson_id = ?", lessonId);
    }

    @Test
    @DisplayName("First activity → sortOrder=1, second activity → retry → sortOrder=2")
    void retryAfterCollisionGetsNextSortOrder() {
        ActivityResponse first = activityService.create(lessonId, request(), userId);
        assertNotNull(first.getId(), "First activity must be persisted");
        assertEquals(1, first.getSortOrder(), "First activity must have sortOrder=1");

        ActivityResponse second = activityService.create(lessonId, request(), userId);
        assertNotNull(second.getId(), "Second activity must be persisted");
        assertEquals(2, second.getSortOrder(), "Second activity must have sortOrder=2 after retry");

        Long count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM activity WHERE lesson_id = ? AND is_deleted = false",
                Long.class, lessonId);
        assertEquals(2L, count, "Exactly 2 active activities must exist");

        List<Map<String, Object>> sortOrders = jdbc.queryForList(
                "SELECT sort_order FROM activity WHERE lesson_id = ? AND is_deleted = false ORDER BY sort_order ASC",
                lessonId);
        assertEquals(1, sortOrders.get(0).get("sort_order"), "First sortOrder must be 1");
        assertEquals(2, sortOrders.get(1).get("sort_order"), "Second sortOrder must be 2");
    }

    @Test
    @DisplayName("No AssertionFailure or UnexpectedRollbackException during retry")
    void noUnexpectedExceptionsDuringRetry() {
        ActivityResponse first = activityService.create(lessonId, request(), userId);
        assertNotNull(first.getId());

        assertDoesNotThrow(() -> activityService.create(lessonId, request(), userId),
                "Retry must not throw AssertionFailure or UnexpectedRollbackException");

        Long count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM activity WHERE lesson_id = ? AND is_deleted = false",
                Long.class, lessonId);
        assertTrue(count >= 2, "At least 2 activities must exist after successful retries");
    }

    @Test
    @DisplayName("Retry: audit created exactly once, both activities have unique codes, 2 rows in DB")
    void retryAuditExactlyOnceAndUniqueCodes() {
        Long auditBefore = jdbc.queryForObject(
                "SELECT COUNT(*) FROM audit_events WHERE event_type = 'ACTIVITY_CREATED'",
                Long.class);

        ActivityResponse first = activityService.create(lessonId, request(), userId);
        ActivityResponse second = activityService.create(lessonId, request(), userId);

        assertNotNull(first.getId());
        assertNotNull(second.getId());
        assertNotEquals(first.getId(), second.getId(), "Two distinct activities must be created");

        Long auditAfter = jdbc.queryForObject(
                "SELECT COUNT(*) FROM audit_events WHERE event_type = 'ACTIVITY_CREATED'",
                Long.class);
        assertEquals(auditBefore + 2, auditAfter,
                "Exactly 2 ACTIVITY_CREATED audit events must exist (one per successful create)");

        Long activityCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM activity WHERE lesson_id = ? AND is_deleted = false",
                Long.class, lessonId);
        assertEquals(2L, activityCount, "Exactly 2 active activities must exist in DB");

        String code1 = jdbc.queryForObject(
                "SELECT code FROM activity WHERE id = ?", String.class, first.getId());
        String code2 = jdbc.queryForObject(
                "SELECT code FROM activity WHERE id = ?", String.class, second.getId());
        assertNotEquals(code1, code2, "Each activity must have a unique code from sequence");
    }
}
