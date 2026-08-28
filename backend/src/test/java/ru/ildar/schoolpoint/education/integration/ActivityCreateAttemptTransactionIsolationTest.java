package ru.ildar.schoolpoint.education.integration;

import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.application.service.ActivityCreateAttemptService;
import ru.ildar.schoolpoint.support.TestOutboxConfig;
import ru.ildar.schoolpoint.support.TestSupportConfig;
import ru.ildar.schoolpoint.support.TestUserFactory;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Доказательство, что {@link ActivityCreateAttemptService#createAttempt}
 * выполняется в отдельной физической транзакции ({@code REQUIRES_NEW}).
 * <p>
 * Тест:
 * 1. Открывает внешнюю транзакцию.
 * 2. Вызывает {@code createAttempt} внутри неё.
 * 3. Откатывает внешнюю транзакцию.
 * 4. Убеждается, что Activity <b>сохранилась</b> в БД —
 *    значит inner TX завершилась коммитом независимо от outer TX.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.main.allow-bean-definition-overriding=true")
@Import({TestSupportConfig.class, TestOutboxConfig.class})
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@DisplayName("ActivityCreateAttemptService: REQUIRES_NEW transaction isolation")
class ActivityCreateAttemptTransactionIsolationTest {

    @Autowired private ActivityCreateAttemptService attemptService;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PlatformTransactionManager transactionManager;
    @Autowired private TestUserFactory testUserFactory;

    private Long userId;
    private Long lessonId;

    @BeforeAll
    void setUpHierarchy() {
        try { jdbc.execute("CREATE SEQUENCE IF NOT EXISTS activity_code_seq START WITH 1 INCREMENT BY 1"); }
        catch (Exception ignored) {}

        UserEntity admin = testUserFactory.createSystemAdmin("tx-iso@test.com", "admin123");
        userId = admin.getId();

        jdbc.update("""
            INSERT INTO education_system (code, name, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            SELECT 'ES-TX-ISO', 'TX ISO ES', true, false, 0, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM education_system WHERE code = 'ES-TX-ISO')
            """, userId, userId);
        Long esId = jdbc.queryForObject("SELECT id FROM education_system WHERE code = 'ES-TX-ISO'", Long.class);

        jdbc.update("""
            INSERT INTO education_program (education_system_id, title, current_version, is_archived, is_deleted, version, created_by, updated_by, created_at, updated_at)
            SELECT ?, 'TX ISO Program', 1, false, false, 0, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM education_program WHERE title = 'TX ISO Program')
            """, esId, userId, userId);
        Long programId = jdbc.queryForObject("SELECT id FROM education_program WHERE title = 'TX ISO Program'", Long.class);

        jdbc.update("""
            INSERT INTO grade_level (code, name, level, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
            SELECT 'GL-TX-ISO', 'Grade TX ISO', 1, 1, true, false, 0, ?, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM grade_level WHERE code = 'GL-TX-ISO')
            """, esId, userId, userId);
        Long glId = jdbc.queryForObject("SELECT id FROM grade_level WHERE code = 'GL-TX-ISO'", Long.class);

        jdbc.update("""
            INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
            SELECT 'ST-TX-ISO', 'TX ISO Type', 'key.tx.iso', 1, true, false, 0, ?, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM subject_type WHERE code = 'ST-TX-ISO')
            """, esId, userId, userId);
        Long stId = jdbc.queryForObject("SELECT id FROM subject_type WHERE code = 'ST-TX-ISO'", Long.class);

        jdbc.update("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            SELECT 'TX ISO Subject', 'key.tx.iso.sub', ?, 1, true, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM subject_dictionary WHERE name = 'TX ISO Subject')
            """, stId);
        Long subjectId = jdbc.queryForObject("SELECT id FROM subject_dictionary WHERE name = 'TX ISO Subject'", Long.class);

        jdbc.update("""
            INSERT INTO program_grade (program_id, grade_level_id, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
            SELECT ?, ?, 1, false, 0, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM program_grade WHERE program_id = ? AND grade_level_id = ?)
            """, programId, glId, userId, userId, programId, glId);
        Long pgId = jdbc.queryForObject("SELECT id FROM program_grade WHERE program_id = ? AND grade_level_id = ?", Long.class, programId, glId);

        jdbc.update("""
            INSERT INTO program_grade_subject (program_grade_id, subject_id, sort_order, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            SELECT ?, ?, 1, true, false, 0, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM program_grade_subject WHERE program_grade_id = ? AND subject_id = ?)
            """, pgId, subjectId, userId, userId, pgId, subjectId);
        Long pgsId = jdbc.queryForObject("SELECT id FROM program_grade_subject WHERE program_grade_id = ? AND subject_id = ?", Long.class, pgId, subjectId);

        jdbc.update("""
            INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, visibility_scope, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            SELECT ?, 'T-TX-ISO-001', 'TX ISO Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM topic WHERE code = 'T-TX-ISO-001')
            """, pgsId, userId, userId);
        Long topicId = jdbc.queryForObject("SELECT id FROM topic WHERE code = 'T-TX-ISO-001'", Long.class);

        jdbc.update("""
            INSERT INTO lesson (topic_id, code, title, sort_order, status, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            SELECT ?, 'L-TX-ISO-001', 'TX ISO Lesson', 1, 'DRAFT', 1, false, 0, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM lesson WHERE code = 'L-TX-ISO-001')
            """, topicId, userId, userId);
        lessonId = jdbc.queryForObject("SELECT id FROM lesson WHERE code = 'L-TX-ISO-001'", Long.class);
    }

    private ActivityCreateRequest request() {
        return new ActivityCreateRequest(
                lessonId, "TX ISO Activity", "desc", "TASK",
                null, null, null, "EASY", 10, null
        );
    }

    @Test
    @DisplayName("Outer TX rolls back, but Activity from REQUIRES_NEW persists")
    void outerTxRollbackDoesNotAffectInnerTxCommit() {
        TransactionTemplate tx = new TransactionTemplate(transactionManager);

        Long activityId = tx.execute(status -> {
            var activity = attemptService.createAttempt(lessonId, request(), userId);
            status.setRollbackOnly();
            return activity.getId();
        });

        Long count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM activity WHERE id = ?", Long.class, activityId);
        assertEquals(1L, count,
                "REQUIRES_NEW committed independently — Activity persists after outer TX rollback");
    }

    @Test
    @DisplayName("Without outer TX: createAttempt creates and commits normally")
    void createAttemptCommitsWithoutOuterTx() {
        var activity = attemptService.createAttempt(lessonId, request(), userId);

        assertNotNull(activity.getId());
        Long count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM activity WHERE id = ?", Long.class, activity.getId());
        assertEquals(1L, count);
    }

    @Test
    @DisplayName("createAttempt receives lessonId, loads Lesson inside its own TX, creates Activity")
    void createAttemptLoadsLessonInsideOwnTransaction() {
        var activity = attemptService.createAttempt(lessonId, request(), userId);

        assertNotNull(activity.getId(), "Activity must be persisted");
        assertEquals("TX ISO Activity", activity.getTitle());
        assertEquals("TASK", activity.getActivityType().name());

        assertNotNull(activity.getLesson(), "Activity must reference a Lesson");
        assertEquals(lessonId, activity.getLesson().getId(),
                "Lesson ID on Activity must match the lessonId passed to createAttempt");

        Long count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM activity WHERE id = ? AND lesson_id = ?",
                Long.class, activity.getId(), lessonId);
        assertEquals(1L, count,
                "Activity must be linked to the correct Lesson via lesson_id FK");
    }
}
