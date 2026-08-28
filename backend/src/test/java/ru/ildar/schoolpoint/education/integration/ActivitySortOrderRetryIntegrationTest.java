package ru.ildar.schoolpoint.education.integration;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Standalone PostgreSQL integration tests for the activity sort-order retry fix.
 * <p>
 * Reproduces the root cause of the runtime HTTP 500 on
 * {@code POST /api/v1/lessons/{lessonId}/activities}: soft-deleted activities still
 * occupy their {@code (lesson_id, sort_order)} slot in the FULL unique constraint
 * {@code uk_activity_lesson_sort} (V6), while the old
 * {@code findMaxSortOrderByLessonId} computed MAX only over {@code is_deleted = false}
 * rows — producing a sort_order that collided with a deleted row on every attempt.
 * <p>
 * Verifies:
 * <ul>
 *   <li>A. MAX over ALL rows includes soft-deleted rows → next = MAX+1 never collides</li>
 *   <li>B. MAX over active-only rows misses deleted rows → insert at computed value FAILS
 *          with duplicate key on {@code uk_activity_lesson_sort} (root-cause regression)</li>
 *   <li>C. the FULL unique constraint still rejects duplicate sort_order among active rows</li>
 * </ul>
 * Does NOT use Spring context — connects directly to PostgreSQL via JDBC.
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@DisplayName("Activity sort_order vs soft-deleted rows (PostgreSQL standalone)")
class ActivitySortOrderRetryIntegrationTest {

    private static final String DB_URL = System.getProperty("test.datasource.url",
            "jdbc:postgresql://localhost:5432/schoolpoint_test");
    private static final String DB_USER = System.getProperty("test.datasource.username", "postgres");
    private static final String DB_PASSWORD = System.getProperty("test.datasource.password", "");

    private Connection connection;
    private long seq;

    @BeforeAll
    void setUp() throws SQLException {
        connection = DriverManager.getConnection(DB_URL, DB_USER, DB_PASSWORD);
        connection.setAutoCommit(false);
        seq = 0;
    }

    @AfterAll
    void tearDown() throws SQLException {
        if (connection != null && !connection.isClosed()) {
            connection.rollback();
            connection.close();
        }
    }

    private String uniqueCode() {
        return "so" + (++seq);
    }

    private int uniqueSort() {
        return (int) (++seq + 20000);
    }

    private long createMinimalHierarchy() throws SQLException {
        long userId = insertAndReturnId("""
            INSERT INTO users (username, password_hash, role_id, created_at)
            VALUES (?, '$2a$10$dummyhash', 1, NOW()) RETURNING id
            """, "sortorder-" + System.nanoTime());

        long programId = insertAndReturnId("""
            INSERT INTO education_program (education_system_id, title, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (1, ?, 1, ?, ?, NOW(), NOW()) RETURNING id
            """, "PR" + uniqueCode(), userId, userId);

        long gradeLevelId = insertAndReturnId("""
            INSERT INTO grade_level (code, name, name_key, sort_order, education_system_id, is_active, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, 1, true, ?, ?, NOW(), NOW()) RETURNING id
            """, uniqueCode(), "Grade" + uniqueCode(), "key." + uniqueCode(), uniqueSort(), userId, userId);

        execute("""
            INSERT INTO subject_type (code, name, name_key, sort_order, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, 1, ?, ?, NOW(), NOW())
            """, uniqueCode(), "Type" + uniqueCode(), "key." + uniqueCode(), uniqueSort(), userId, userId);

        long subjectTypeId = selectLong("SELECT id FROM subject_type WHERE education_system_id = 1 ORDER BY id DESC LIMIT 1");

        long subjectId = insertAndReturnId("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, true, NOW(), NOW()) RETURNING id
            """, "Subject" + uniqueCode(), "key." + uniqueCode(), subjectTypeId, uniqueSort());

        long programGradeId = insertAndReturnId("""
            INSERT INTO program_grade (program_id, grade_level_id, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, NOW(), NOW()) RETURNING id
            """, programId, gradeLevelId, userId, userId);

        long pgsId = insertAndReturnId("""
            INSERT INTO program_grade_subject (program_grade_id, subject_id, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, NOW(), NOW()) RETURNING id
            """, programGradeId, subjectId, userId, userId);

        long topicId = insertAndReturnId("""
            INSERT INTO topic (program_grade_subject_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, 1, ?, ?, NOW(), NOW()) RETURNING id
            """, pgsId, uniqueCode(), "TP" + uniqueCode(), uniqueSort(), userId, userId);

        return insertAndReturnId("""
            INSERT INTO lesson (topic_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, 1, ?, ?, NOW(), NOW()) RETURNING id
            """, topicId, uniqueCode(), "LS" + uniqueCode(), uniqueSort(), userId, userId);
    }

    private void insertActivity(long lessonId, int sortOrder, boolean deleted) throws SQLException {
        String sql = """
            INSERT INTO activity (lesson_id, code, title, activity_type, sort_order, is_deleted, deleted_at, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, 'Test Activity', 'TASK', ?, ?, CASE WHEN ? THEN NOW() END, 1, 1, NOW(), NOW())
            """;
        try (PreparedStatement ps = connection.prepareStatement(sql)) {
            ps.setLong(1, lessonId);
            ps.setString(2, uniqueCode());
            ps.setInt(3, sortOrder);
            ps.setBoolean(4, deleted);
            ps.setBoolean(5, deleted);
            ps.executeUpdate();
        }
    }

    private int maxSortOrderAllRows(long lessonId) throws SQLException {
        return selectInt("""
            SELECT COALESCE(MAX(sort_order), 0) FROM activity WHERE lesson_id = ?
            """, lessonId);
    }

    private int maxSortOrderActiveRows(long lessonId) throws SQLException {
        return selectInt("""
            SELECT COALESCE(MAX(sort_order), 0) FROM activity WHERE lesson_id = ? AND is_deleted = false
            """, lessonId);
    }

    private int selectInt(String sql, Object... params) throws SQLException {
        try (PreparedStatement ps = connection.prepareStatement(sql)) {
            for (int i = 0; i < params.length; i++) {
                ps.setObject(i + 1, params[i]);
            }
            try (ResultSet rs = ps.executeQuery()) {
                assertTrue(rs.next(), "Expected row");
                return rs.getInt(1);
            }
        }
    }

    private long insertAndReturnId(String sql, Object... params) throws SQLException {
        try (PreparedStatement ps = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            for (int i = 0; i < params.length; i++) {
                ps.setObject(i + 1, params[i]);
            }
            ps.executeUpdate();
            try (ResultSet rs = ps.getGeneratedKeys()) {
                assertTrue(rs.next(), "Expected generated key");
                return rs.getLong(1);
            }
        }
    }

    private void execute(String sql, Object... params) throws SQLException {
        try (PreparedStatement ps = connection.prepareStatement(sql)) {
            for (int i = 0; i < params.length; i++) {
                ps.setObject(i + 1, params[i]);
            }
            ps.executeUpdate();
        }
    }

    private long selectLong(String sql) throws SQLException {
        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery(sql)) {
            assertTrue(rs.next(), "Expected row");
            return rs.getLong(1);
        }
    }

    // ── A. Root-cause scenario: soft-deleted rows occupy sort_order slots ──

    @Test
    @DisplayName("A. deleted rows at 1,2 → MAX over ALL rows = 2 → insert at 3 succeeds")
    void softDeletedRowsIncludedInMaxAndNextSlotFree() throws SQLException {
        long lessonId = createMinimalHierarchy();
        insertActivity(lessonId, 1, true);
        insertActivity(lessonId, 2, true);
        connection.commit();

        assertEquals(2, maxSortOrderAllRows(lessonId),
                "MAX over ALL rows must include soft-deleted rows");

        int nextSortOrder = maxSortOrderAllRows(lessonId) + 1;
        assertEquals(3, nextSortOrder);

        assertDoesNotThrow(() -> {
            insertActivity(lessonId, nextSortOrder, false);
            connection.commit();
        }, "Insert at MAX(all rows)+1 must NOT collide with deleted rows");
    }

    // ── B. Regression: old active-only MAX → collision with deleted row ──

    @Test
    @DisplayName("B. deleted row at 1 → MAX over active rows = 0 → insert at 1 FAILS (uk_activity_lesson_sort)")
    void oldActiveOnlyMaxCollidesWithDeletedRow() throws SQLException {
        long lessonId = createMinimalHierarchy();
        insertActivity(lessonId, 1, true);
        connection.commit();

        assertEquals(0, maxSortOrderActiveRows(lessonId),
                "MAX over active-only rows misses the deleted row (old query behavior)");

        SQLException ex = assertThrows(SQLException.class, () -> {
            insertActivity(lessonId, 1, false);
            connection.commit();
        }, "Insert at the value computed by the OLD query must collide with the deleted row");
        assertTrue(ex.getMessage().contains("uk_activity_lesson_sort"),
                "Expected duplicate key on uk_activity_lesson_sort, got: " + ex.getMessage());
        connection.rollback();
    }

    // ── C. Full unique constraint still enforced for active rows ──

    @Test
    @DisplayName("C. duplicate sort_order among active rows → rejected by uk_activity_lesson_sort")
    void fullConstraintStillRejectsDuplicateActiveSortOrder() throws SQLException {
        long lessonId = createMinimalHierarchy();
        insertActivity(lessonId, 5, false);
        connection.commit();

        SQLException ex = assertThrows(SQLException.class, () -> {
            insertActivity(lessonId, 5, false);
            connection.commit();
        }, "Second active row at the same sort_order must be rejected");
        assertTrue(ex.getMessage().contains("uk_activity_lesson_sort"),
                "Expected duplicate key on uk_activity_lesson_sort, got: " + ex.getMessage());
        connection.rollback();
    }
}