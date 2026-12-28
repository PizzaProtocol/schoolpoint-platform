package ru.ildar.schoolpoint.education.domain;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import ru.ildar.schoolpoint.support.container.PostgresSchemaBaseline;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Types;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;

/**
 * BE-1.4: Database-level CHECK / NOT NULL constraint tests for:
 * <ul>
 *   <li>{@code users.default_lessons_per_topic} (V228)</li>
 *   <li>{@code topic.target_lessons_count} (V229)</li>
 * </ul>
 *
 * <p>Uses bare Testcontainers + JDBC intentionally; the shared PostgreSQL test-schema
 * bootstrap lives in {@link PostgresSchemaBaseline} and is reused by
 * {@code AbstractPostgresIntegrationTest}.
 */
@Testcontainers
@DisplayName("DB constraints: default_lessons_per_topic and target_lessons_count (BE-1.4)")
class DbConstraintsIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("schoolpoint_test")
            .withUsername("test")
            .withPassword("test");

    private static long roleId;
    private static long userId;
    private static long programGradeSubjectId;

    private Connection connection;

    @BeforeAll
    static void migrateAndSeed() throws SQLException {
        // Apply the canonical clean-install baseline (state at 2024.12.3.1) plus the
        // post-baseline migrations (V228, V229, V2024_12_04_*). Historical migrations
        // V125/V205/V224 are not replayed one-by-one on a clean database.
        PostgresSchemaBaseline.bootstrapFreshDatabase(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        seedFixture();
    }

    private static void seedFixture() throws SQLException {
        String suffix = unique();
        String codeSuffix = suffix.toUpperCase();

        try (Connection seed = DriverManager.getConnection(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())) {
            seed.setAutoCommit(false);

            roleId = insertAndReturnId(seed, """
                    INSERT INTO roles (code, name_key, description_key)
                    VALUES (?, ?, ?) RETURNING id
                    """, "role_be14_" + suffix, "role.be14." + suffix, "Role BE14 " + suffix);

            userId = insertAndReturnId(seed, """
                    INSERT INTO users (username, password_hash, display_name, status, role_id)
                    VALUES (?, '$2a$10$dummyhash', ?, 'ACTIVE', ?) RETURNING id
                    """, "be14_" + suffix, "BE14 User " + suffix, roleId);

            long educationSystemId = insertAndReturnId(seed, """
                    INSERT INTO education_system (code, name, created_by, updated_by)
                    VALUES (?, ?, ?, ?) RETURNING id
                    """, "ES_BE14_" + codeSuffix, "Education System BE14 " + suffix, userId, userId);

            long gradeLevelId = insertAndReturnId(seed, """
                    INSERT INTO grade_level (code, name, level, is_active, created_by, updated_by)
                    VALUES (?, ?, ?, true, ?, ?) RETURNING id
                    """, "GL_BE14_" + codeSuffix, "Grade BE14 " + suffix,
                    100000 + Math.abs(suffix.hashCode() % 100000), userId, userId);

            long subjectTypeId = insertAndReturnId(seed, """
                    INSERT INTO subject_type (code, name, sort_order, name_key, education_system_id, created_by, updated_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id
                    """, "ST_BE14_" + codeSuffix, "Subject Type BE14 " + suffix,
                    100000 + Math.abs(suffix.hashCode() % 100000), "subject_type.be14." + suffix,
                    educationSystemId, userId, userId);

            long subjectId = insertAndReturnId(seed, """
                    INSERT INTO subject_dictionary (name, subject_type_id, sort_order, name_key)
                    VALUES (?, ?, ?, ?) RETURNING id
                    """, "Subject BE14 " + suffix, subjectTypeId,
                    100000 + Math.abs(suffix.hashCode() % 100000), "subject.be14." + suffix);

            long programId = insertAndReturnId(seed, """
                    INSERT INTO education_program (title, current_version, created_by, updated_by, education_system_id)
                    VALUES (?, 1, ?, ?, ?) RETURNING id
                    """, "Program BE14 " + suffix, userId, userId, educationSystemId);

            long programGradeId = insertAndReturnId(seed, """
                    INSERT INTO program_grade (program_id, grade_level_id, created_by, updated_by)
                    VALUES (?, ?, ?, ?) RETURNING id
                    """, programId, gradeLevelId, userId, userId);

            programGradeSubjectId = insertAndReturnId(seed, """
                    INSERT INTO program_grade_subject (program_grade_id, subject_id, created_by, updated_by)
                    VALUES (?, ?, ?, ?) RETURNING id
                    """, programGradeId, subjectId, userId, userId);

            seed.commit();
        }
    }

    @BeforeEach
    void openConnection() throws SQLException {
        connection = DriverManager.getConnection(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        connection.setAutoCommit(false);
    }

    @AfterEach
    void rollbackAndClose() throws SQLException {
        if (connection != null) {
            try {
                connection.rollback();
            } finally {
                connection.close();
            }
        }
    }

    // ── users.default_lessons_per_topic (V228) ────────────────────

    @ParameterizedTest(name = "users.default_lessons_per_topic = {0} rejected with SQLSTATE 23514")
    @ValueSource(ints = {0, 51})
    void usersDefaultLessonsPerTopic_rejectsOutOfRange(int value) {
        String username = uniqueUsername();

        assertInsertRejected("23514", () -> insertUser(username, value));
    }

    @ParameterizedTest(name = "users.default_lessons_per_topic = NULL rejected with SQLSTATE 23502")
    @NullSource
    void usersDefaultLessonsPerTopic_rejectsNull(Integer value) {
        String username = uniqueUsername();

        assertInsertRejected("23502", () -> insertUser(username, value));
    }

    // ── topic.target_lessons_count (V229) ─────────────────────────

    @ParameterizedTest(name = "topic.target_lessons_count = {0} rejected with SQLSTATE 23514")
    @ValueSource(ints = {0, 51})
    void topicTargetLessonsCount_rejectsOutOfRange(int value) {
        String code = uniqueCode();

        assertInsertRejected("23514", () -> insertTopic(code, value, uniqueSortOrder()));
    }

    @ParameterizedTest(name = "topic.target_lessons_count = {0} accepted")
    @NullSource
    @ValueSource(ints = {1, 50})
    void topicTargetLessonsCount_acceptsNullAndBoundaries(Integer value) throws SQLException {
        insertTopic(uniqueCode(), value, uniqueSortOrder());
    }

    // ── Helpers ───────────────────────────────────────────────────

    private void insertUser(String username, Integer defaultLessonsPerTopic) throws SQLException {
        try (PreparedStatement ps = connection.prepareStatement("""
                INSERT INTO users (username, password_hash, display_name, status, role_id, default_lessons_per_topic)
                VALUES (?, '$2a$10$dummyhash', 'BE14 Test User', 'ACTIVE', ?, ?)
                """)) {
            ps.setString(1, username);
            ps.setLong(2, roleId);
            if (defaultLessonsPerTopic == null) {
                ps.setNull(3, Types.INTEGER);
            } else {
                ps.setInt(3, defaultLessonsPerTopic);
            }
            ps.executeUpdate();
        }
    }

    private void insertTopic(String code, Integer targetLessonsCount, int sortOrder) throws SQLException {
        try (PreparedStatement ps = connection.prepareStatement("""
                INSERT INTO topic (
                    program_grade_subject_id, code, title, sort_order, status, visibility_scope,
                    current_version, is_deleted, version, created_by, updated_by, created_at, updated_at,
                    target_lessons_count
                )
                VALUES (?, ?, ?, ?, 'DRAFT', 'PRIVATE', 1, false, 0, ?, ?, NOW(), NOW(), ?)
                """)) {
            ps.setLong(1, programGradeSubjectId);
            ps.setString(2, code);
            ps.setString(3, "Topic " + code);
            ps.setInt(4, sortOrder);
            ps.setLong(5, userId);
            ps.setLong(6, userId);
            if (targetLessonsCount == null) {
                ps.setNull(7, Types.INTEGER);
            } else {
                ps.setInt(7, targetLessonsCount);
            }
            ps.executeUpdate();
        }
    }

    private void assertInsertRejected(String expectedSqlState, SqlAction action) {
        try {
            action.run();
            fail("Expected SQLException with SQLSTATE " + expectedSqlState + " but insert succeeded");
        } catch (SQLException e) {
            assertEquals(expectedSqlState, e.getSQLState(),
                    "Unexpected SQLSTATE: " + e.getMessage());
        }
    }

    private static long insertAndReturnId(Connection conn, String sql, Object... params) throws SQLException {
        try (PreparedStatement ps = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            for (int i = 0; i < params.length; i++) {
                ps.setObject(i + 1, params[i]);
            }
            ps.executeUpdate();
            try (ResultSet rs = ps.getGeneratedKeys()) {
                if (!rs.next()) {
                    throw new SQLException("Expected generated key");
                }
                return rs.getLong(1);
            }
        }
    }

    private static String unique() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }

    private static String uniqueUsername() {
        return "be14_" + unique();
    }

    private static String uniqueCode() {
        return "TOPIC_BE14_" + unique();
    }

    private static int uniqueSortOrder() {
        return 100000 + Math.abs(unique().hashCode() % 100000);
    }

    @FunctionalInterface
    private interface SqlAction {
        void run() throws SQLException;
    }
}
