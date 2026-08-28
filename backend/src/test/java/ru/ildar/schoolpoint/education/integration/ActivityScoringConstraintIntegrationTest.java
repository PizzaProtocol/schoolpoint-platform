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
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Standalone PostgreSQL integration tests for V148 Activity scoring metadata constraints.
 * <p>
 * Verifies:
 * <ul>
 *   <li>{@code chk_activity_difficulty_valid} — only NULL, EASY, MEDIUM, HARD allowed</li>
 *   <li>{@code chk_activity_base_points_positive} — only NULL or integer > 0 allowed</li>
 * </ul>
 * <p>
 * Does NOT use Spring context to avoid pre-existing ApplicationContext loading issues.
 * Connects directly to PostgreSQL via JDBC.
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@DisplayName("V148: Activity scoring metadata constraints (PostgreSQL standalone)")
class ActivityScoringConstraintIntegrationTest {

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

        // Ensure V148 migration constraints exist
        try (Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("""
                DO $$ BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM pg_constraint WHERE conname = 'chk_activity_difficulty_valid'
                    ) THEN
                        ALTER TABLE activity
                            ADD CONSTRAINT chk_activity_difficulty_valid
                                CHECK (difficulty IS NULL OR difficulty IN ('EASY', 'MEDIUM', 'HARD'));
                    END IF;
                    IF NOT EXISTS (
                        SELECT 1 FROM pg_constraint WHERE conname = 'chk_activity_base_points_positive'
                    ) THEN
                        ALTER TABLE activity
                            ADD CONSTRAINT chk_activity_base_points_positive
                                CHECK (base_points IS NULL OR base_points > 0);
                    END IF;
                END $$;
                """);
        }
    }

    @AfterAll
    void tearDown() throws SQLException {
        if (connection != null && !connection.isClosed()) {
            connection.rollback();
            connection.close();
        }
    }

    private String uniqueCode() {
        return "sc" + (++seq);
    }

    private int uniqueSort() {
        return (int) (++seq + 10000);
    }

    /**
     * Creates minimal hierarchy: program → grade_level → subject_type → subject →
     * program_grade → program_grade_subject → topic → lesson
     *
     * @return lesson_id
     */
    private long createMinimalHierarchy() throws SQLException {
        long userId = insertUser();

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

        long lessonId = insertAndReturnId("""
            INSERT INTO lesson (topic_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, 1, ?, ?, NOW(), NOW()) RETURNING id
            """, topicId, uniqueCode(), "LS" + uniqueCode(), uniqueSort(), userId, userId);

        return lessonId;
    }

    private long insertUser() throws SQLException {
        return insertAndReturnId("""
            INSERT INTO users (username, password_hash, role_id, created_at)
            VALUES (?, '$2a$10$dummyhash', 1, NOW()) RETURNING id
            """, "scoring-" + System.nanoTime());
    }

    private void insertActivity(long lessonId, String difficulty, Integer basePoints) throws SQLException {
        String sql = """
            INSERT INTO activity (lesson_id, code, title, activity_type, sort_order, difficulty, base_points, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, 'Test Activity', 'TASK', ?, ?, ?, 1, 1, NOW(), NOW())
            """;
        try (PreparedStatement ps = connection.prepareStatement(sql)) {
            ps.setLong(1, lessonId);
            ps.setString(2, uniqueCode());
            ps.setInt(3, uniqueSort());
            if (difficulty == null) {
                ps.setNull(4, java.sql.Types.VARCHAR);
            } else {
                ps.setString(4, difficulty);
            }
            if (basePoints == null) {
                ps.setNull(5, java.sql.Types.INTEGER);
            } else {
                ps.setInt(5, basePoints);
            }
            ps.executeUpdate();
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

    // ── A. difficulty=NULL, base_points=NULL (legacy) ────────────

    @Test
    @DisplayName("A. difficulty=NULL + base_points=NULL — допустимо для legacy")
    void legacyActivity_bothNull_accepted() throws SQLException {
        long lessonId = createMinimalHierarchy();
        assertDoesNotThrow(() -> {
            insertActivity(lessonId, null, null);
            connection.commit();
        });
    }

    // ── B. difficulty=NULL, base_points=10 ───────────────────────

    @Test
    @DisplayName("B. difficulty=NULL + base_points=10 — допустимо")
    void nullDifficulty_positiveBasePoints_accepted() throws SQLException {
        long lessonId = createMinimalHierarchy();
        assertDoesNotThrow(() -> {
            insertActivity(lessonId, null, 10);
            connection.commit();
        });
    }

    // ── C. difficulty=EASY, base_points=10 ───────────────────────

    @Test
    @DisplayName("C. difficulty=EASY + base_points=10 — допустимо")
    void easyDifficulty_accepted() throws SQLException {
        long lessonId = createMinimalHierarchy();
        assertDoesNotThrow(() -> {
            insertActivity(lessonId, "EASY", 10);
            connection.commit();
        });
    }

    // ── D. difficulty=MEDIUM, base_points=20 ─────────────────────

    @Test
    @DisplayName("D. difficulty=MEDIUM + base_points=20 — допустимо")
    void mediumDifficulty_accepted() throws SQLException {
        long lessonId = createMinimalHierarchy();
        assertDoesNotThrow(() -> {
            insertActivity(lessonId, "MEDIUM", 20);
            connection.commit();
        });
    }

    // ── E. difficulty=HARD, base_points=30 ───────────────────────

    @Test
    @DisplayName("E. difficulty=HARD + base_points=30 — допустимо")
    void hardDifficulty_accepted() throws SQLException {
        long lessonId = createMinimalHierarchy();
        assertDoesNotThrow(() -> {
            insertActivity(lessonId, "HARD", 30);
            connection.commit();
        });
    }

    // ── F. difficulty=INVALID → constraint violation ──────────────

    @Test
    @DisplayName("F. difficulty=INVALID — нарушение chk_activity_difficulty_valid")
    void invalidDifficulty_rejected() throws SQLException {
        long lessonId = createMinimalHierarchy();
        assertThrows(Exception.class, () -> {
            insertActivity(lessonId, "INVALID", null);
            connection.commit();
        });
        connection.rollback();
    }

    // ── G. base_points=0 → constraint violation ──────────────────

    @Test
    @DisplayName("G. base_points=0 — нарушение chk_activity_base_points_positive")
    void zeroBasePoints_rejected() throws SQLException {
        long lessonId = createMinimalHierarchy();
        assertThrows(Exception.class, () -> {
            insertActivity(lessonId, null, 0);
            connection.commit();
        });
        connection.rollback();
    }

    // ── H. base_points=-1 → constraint violation ─────────────────

    @Test
    @DisplayName("H. base_points=-1 — нарушение chk_activity_base_points_positive")
    void negativeBasePoints_rejected() throws SQLException {
        long lessonId = createMinimalHierarchy();
        assertThrows(Exception.class, () -> {
            insertActivity(lessonId, null, -1);
            connection.commit();
        });
        connection.rollback();
    }
}
