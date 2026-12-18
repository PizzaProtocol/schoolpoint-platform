package ru.ildar.schoolpoint.education.domain;

import org.flywaydb.core.Flyway;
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

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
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
 * <p>Uses bare Testcontainers + JDBC + Flyway API intentionally: the Spring
 * {@code testcontainers} profile context currently cannot start due to an empty
 * {@code schoolpoint.invitation.token.secret}, which is a separate task.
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
    static void migrateAndSeed() throws SQLException, IOException {
        // The repository's historical migrations (V1..V2024_12_03_01) cannot be
        // applied one-by-one on a clean database due to pre-existing drift:
        //   - V122 inserts permissions.id = 1499 without advancing permissions_id_seq (V125 fails);
        //   - V205 uses permission_domain value 'MEDIA_ASSET' never added to the enum;
        //   - V224 references invitation_mode before V2024_12_03_01 creates it;
        //   - the bundled schema_baseline.sql header is not SQL-comment-prefixed.
        // db/bootstrap/schema_baseline.sql is the project's canonical clean-install
        // baseline artifact (state at 2024.12.3.1). Load it, applying the minimal
        // compatibility fixes above, then let Flyway apply the post-baseline
        // migrations, including V228 and V229.
        Path baseline = Path.of("db/bootstrap/schema_baseline.sql");
        if (!Files.exists(baseline)) {
            baseline = Path.of("backend/db/bootstrap/schema_baseline.sql");
        }
        try (Connection conn = DriverManager.getConnection(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())) {
            String baselineSql = Files.readString(baseline);
            baselineSql = baselineSql.substring(baselineSql.indexOf("-- V1__"))
                    .replace("-- V125__",
                            "SELECT setval('permissions_id_seq', (SELECT MAX(id) FROM permissions));\n-- V125__")
                    .replace("-- V205__",
                            "ALTER TYPE permission_domain ADD VALUE IF NOT EXISTS 'MEDIA_ASSET';\n-- V205__");
            int v2024Start = baselineSql.indexOf("-- V2024_12_03_01__update_invitation_model.sql");
            String v2024Section = baselineSql.substring(v2024Start);
            baselineSql = baselineSql.substring(0, v2024Start);
            int v224Start = baselineSql.indexOf("-- V224__");
            baselineSql = baselineSql.substring(0, v224Start)
                    + v2024Section + "\n" + baselineSql.substring(v224Start);
            try (Statement stmt = conn.createStatement()) {
                stmt.execute("SET session_replication_role = replica");
            }
            executeSqlScript(conn, baselineSql);
            try (Statement stmt = conn.createStatement()) {
                stmt.execute("SET session_replication_role = origin");
            }
        }

        Path migrations = stagePostBaselineMigrations();
        try {
            Flyway.configure()
                    .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                    .locations("filesystem:" + migrations)
                    .outOfOrder(true)
                    .baselineOnMigrate(true)
                    .baselineVersion("1")
                    .load()
                    .migrate();
        } finally {
            deleteDirectory(migrations);
        }

        seedFixture();
    }

    private static Path stagePostBaselineMigrations() throws IOException {
        Path dir = Files.createTempDirectory("be14-migrations");
        String[] files = {
                "V228__add_default_lessons_per_topic_to_users.sql",
                "V229__add_target_lessons_count_to_topics.sql",
                "V2024_12_04_01__fix_invitation_data_after_v224.sql",
                "V2024_12_04_02__align_invitation_constraints.sql",
                "V2024_12_04_03__invalidate_legacy_invitations.sql"
        };
        for (String file : files) {
            try (InputStream in = DbConstraintsIntegrationTest.class.getClassLoader()
                    .getResourceAsStream("db/migration/" + file)) {
                if (in == null) {
                    throw new IOException("Missing migration resource: " + file);
                }
                Files.copy(in, dir.resolve(file));
            }
        }
        return dir;
    }

    private static void deleteDirectory(Path dir) throws IOException {
        if (dir != null && Files.exists(dir)) {
            try (var files = Files.list(dir)) {
                for (Path file : files.toList()) {
                    Files.deleteIfExists(file);
                }
            }
            Files.deleteIfExists(dir);
        }
    }

    private static void executeSqlScript(Connection conn, String sql) throws SQLException {
        StringBuilder current = new StringBuilder();
        boolean inSingleQuote = false;
        boolean inLineComment = false;
        boolean inBlockComment = false;
        String dollarTag = null;

        for (int i = 0; i < sql.length(); i++) {
            char c = sql.charAt(i);
            char next = i + 1 < sql.length() ? sql.charAt(i + 1) : '\0';

            if (inLineComment) {
                current.append(c);
                if (c == '\n') {
                    inLineComment = false;
                }
                continue;
            }
            if (inBlockComment) {
                current.append(c);
                if (c == '*' && next == '/') {
                    current.append(next);
                    i++;
                    inBlockComment = false;
                }
                continue;
            }
            if (dollarTag != null) {
                if (sql.startsWith(dollarTag, i)) {
                    current.append(dollarTag);
                    i += dollarTag.length() - 1;
                    dollarTag = null;
                } else {
                    current.append(c);
                }
                continue;
            }
            if (inSingleQuote) {
                current.append(c);
                if (c == '\'') {
                    if (next == '\'') {
                        current.append(next);
                        i++;
                    } else {
                        inSingleQuote = false;
                    }
                }
                continue;
            }
            if (c == '-' && next == '-') {
                inLineComment = true;
                current.append(c).append(next);
                i++;
                continue;
            }
            if (c == '/' && next == '*') {
                inBlockComment = true;
                current.append(c).append(next);
                i++;
                continue;
            }
            if (c == '\'') {
                inSingleQuote = true;
                current.append(c);
                continue;
            }
            if (c == '$') {
                int tagEnd = i + 1;
                while (tagEnd < sql.length()
                        && (Character.isLetterOrDigit(sql.charAt(tagEnd)) || sql.charAt(tagEnd) == '_')) {
                    tagEnd++;
                }
                if (tagEnd < sql.length() && sql.charAt(tagEnd) == '$') {
                    dollarTag = sql.substring(i, tagEnd + 1);
                    current.append(dollarTag);
                    i = tagEnd;
                    continue;
                }
            }
            if (c == ';') {
                current.append(c);
                executeStatement(conn, current.toString());
                current.setLength(0);
                continue;
            }
            current.append(c);
        }

        if (!current.toString().isBlank()) {
            executeStatement(conn, current.toString());
        }
    }

    private static void executeStatement(Connection conn, String sql) throws SQLException {
        if (sql.isBlank()) {
            return;
        }
        try (Statement stmt = conn.createStatement()) {
            stmt.execute(sql);
        }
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
