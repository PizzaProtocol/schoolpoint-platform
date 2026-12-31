package ru.ildar.schoolpoint.support.container;

import org.flywaydb.core.Flyway;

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
import java.util.List;

/**
 * Shared PostgreSQL test-schema bootstrap based on the canonical
 * {@code backend/db/bootstrap/schema_baseline.sql} artifact.
 *
 * <p>The historical Flyway chain {@code V1..V229 + V2024_12_*} cannot be replayed
 * from an empty database: V125 collides with explicitly seeded permission ids,
 * V205 uses the {@code MEDIA_ASSET} enum value not present in an older enum, and
 * V2024_12_03_01 / V224 disagree on invitation columns. The project therefore
 * treats {@code schema_baseline.sql} as the clean-install baseline and applies
 * only migrations created after that baseline.</p>
 *
 * <p>Keep {@link #POST_BASELINE_MIGRATIONS} in sync with new migrations; when a
 * migration is added after the baseline, add it here or regenerate the baseline
 * artifact (see {@code backend/db/bootstrap/README.md}). Applied historical
 * migrations are never rewritten.</p>
 */
public final class PostgresSchemaBaseline {

    private static final String[] BASELINE_CANDIDATES = {
            "db/bootstrap/schema_baseline.sql",
            "backend/db/bootstrap/schema_baseline.sql"
    };

    private static final String BASELINE_FLYWAY_VERSION = "1";

    /**
     * Migrations whose effects are not present in {@code schema_baseline.sql}.
     * V226/V227 are already folded into the baseline artifact, so they are not
     * replayed here.
     */
    private static final List<String> POST_BASELINE_MIGRATIONS = List.of(
            "V228__add_default_lessons_per_topic_to_users.sql",
            "V229__add_target_lessons_count_to_topics.sql",
            "V2024_12_04_01__fix_invitation_data_after_v224.sql",
            "V2024_12_04_02__align_invitation_constraints.sql",
            "V2024_12_04_03__invalidate_legacy_invitations.sql",
            "V2026_12_27_01__add_page_geometry_to_pdf_exercise_documents.sql",
            "V2026_12_30_01__add_media_asset_display_title.sql",
            "V2026_12_31_01__add_media_asset_source_reference.sql"
    );

    private static final Object INITIALIZATION_LOCK = new Object();

    private PostgresSchemaBaseline() {
    }

    /**
     * Initializes an empty PostgreSQL test database once. Reuses an already
     * bootstrapped database (for subsequent Spring contexts in the same suite)
     * and fails with a clear message when a non-empty unrelated schema is found.
     */
    public static void initializeIfNeeded(String jdbcUrl, String username, String password) {
        synchronized (INITIALIZATION_LOCK) {
            try (Connection connection = DriverManager.getConnection(jdbcUrl, username, password)) {
                if (isFullyInitialized(connection)) {
                    return;
                }
                if (hasUserTables(connection)) {
                    if (!hasBaselineMarker(connection)) {
                        throw new IllegalStateException(
                                "PostgreSQL test database is not empty and was not bootstrapped from "
                                        + "schema_baseline.sql. Use a fresh/empty test database. jdbcUrl=" + jdbcUrl);
                    }
                } else {
                    applyBaseline(connection);
                }
            } catch (SQLException | IOException e) {
                throw new IllegalStateException(
                        "Failed to apply schema_baseline.sql to PostgreSQL test database " + jdbcUrl, e);
            }
            migratePostBaseline(jdbcUrl, username, password);
        }
    }

    /**
     * Bootstraps a guaranteed-empty database (used by standalone Testcontainers
     * tests): applies the baseline artifact, then the post-baseline migrations.
     */
    public static void bootstrapFreshDatabase(String jdbcUrl, String username, String password) {
        synchronized (INITIALIZATION_LOCK) {
            try (Connection connection = DriverManager.getConnection(jdbcUrl, username, password)) {
                applyBaseline(connection);
            } catch (SQLException | IOException e) {
                throw new IllegalStateException(
                        "Failed to apply schema_baseline.sql to fresh PostgreSQL database " + jdbcUrl, e);
            }
            migratePostBaseline(jdbcUrl, username, password);
        }
    }

    private static boolean isFullyInitialized(Connection connection) throws SQLException {
        if (!hasBaselineMarker(connection)) {
            return false;
        }
        for (String migration : POST_BASELINE_MIGRATIONS) {
            if (!hasSuccessfulMigration(connection, flywayVersionOf(migration))) {
                return false;
            }
        }
        return true;
    }

    private static boolean hasUserTables(Connection connection) throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement(
                "SELECT count(*) FROM information_schema.tables "
                        + "WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'");
             ResultSet rs = statement.executeQuery()) {
            return rs.next() && rs.getLong(1) > 0;
        }
    }

    private static boolean hasBaselineMarker(Connection connection) {
        try (PreparedStatement statement = connection.prepareStatement(
                "SELECT 1 FROM flyway_schema_history "
                        + "WHERE version = ? AND type = 'BASELINE' AND success = true LIMIT 1")) {
            statement.setString(1, BASELINE_FLYWAY_VERSION);
            try (ResultSet rs = statement.executeQuery()) {
                return rs.next();
            }
        } catch (SQLException e) {
            return false;
        }
    }

    private static boolean hasSuccessfulMigration(Connection connection, String version) {
        try (PreparedStatement statement = connection.prepareStatement(
                "SELECT 1 FROM flyway_schema_history WHERE version = ? AND success = true LIMIT 1")) {
            statement.setString(1, version);
            try (ResultSet rs = statement.executeQuery()) {
                return rs.next();
            }
        } catch (SQLException e) {
            return false;
        }
    }

    private static void applyBaseline(Connection connection) throws IOException, SQLException {
        String baselineSql = Files.readString(resolveBaselinePath());
        baselineSql = prepareBaselineSql(baselineSql);

        try (Statement statement = connection.createStatement()) {
            statement.execute("SET session_replication_role = replica");
        }
        try {
            executeSqlScript(connection, baselineSql);
            normalizeBaselineData(connection);
        } finally {
            try (Statement statement = connection.createStatement()) {
                statement.execute("SET session_replication_role = origin");
            }
        }
    }

    /**
     * The historical V205 seed uses permission_domain value {@code MEDIA_ASSET},
     * while the current {@code PermissionDomain} enum and existing environments use
     * {@code MEDIA}. The baseline also lacks the media permissions referenced by
     * V202/V204 screen links (those files only reference {@code MEDIA_ASSET_VIEW}).
     * Normalize/seed these rows after loading the baseline so the Spring context can
     * validate navigation/permission mappings without rewriting applied migrations.
     */
    private static void normalizeBaselineData(Connection connection) throws SQLException {
        try (Statement statement = connection.createStatement()) {
            statement.executeUpdate(
                    "UPDATE permissions SET domain = 'MEDIA' "
                            + "WHERE code = 'MEDIA_ASSET_MANAGE' AND domain = 'MEDIA_ASSET'");

            statement.executeUpdate("""
                    INSERT INTO permissions (
                        code, name, category, active, assignable, domain,
                        short_description, long_description, created_at, updated_at)
                    SELECT 'MEDIA_ASSET_VIEW', 'Просмотр медиафайлов', 'CONTENT', true, true,
                           'MEDIA'::permission_domain,
                           'Разрешение на просмотр реестра медиафайлов (данные и метаданные)',
                           'Permission to view the media asset registry', NOW(), NOW()
                    WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'MEDIA_ASSET_VIEW')
                    """);

            statement.executeUpdate("""
                    INSERT INTO permissions (
                        code, name, category, active, assignable, domain,
                        short_description, long_description, created_at, updated_at)
                    SELECT 'MEDIA_ASSET_DELETE', 'Удаление медиафайла', 'CONTENT', true, true,
                           'MEDIA'::permission_domain,
                           'Разрешение на удаление медиафайлов (аудио, видео, изображения)',
                           'Permission to delete media assets (audio, video, images)', NOW(), NOW()
                    WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'MEDIA_ASSET_DELETE')
                    """);

            statement.executeUpdate("""
                    INSERT INTO role_permissions (role_id, permission_id, created_at)
                    SELECT r.id, p.id, NOW()
                    FROM roles r
                    JOIN permissions p ON p.code = 'MEDIA_ASSET_VIEW'
                    WHERE r.code = 'SYSTEM_ADMIN'
                      AND NOT EXISTS (
                          SELECT 1 FROM role_permissions rp
                          WHERE rp.role_id = r.id AND rp.permission_id = p.id
                      )
                    """);

            statement.executeUpdate("""
                    INSERT INTO screen_permissions (screen_id, permission_id, created_at)
                    SELECT s.id, p.id, NOW()
                    FROM screens s
                    JOIN permissions p ON p.code = 'MEDIA_ASSET_VIEW'
                    WHERE s.code IN ('MEDIA_MANAGEMENT', 'ADMIN_MEDIA_DOCUMENTS')
                      AND NOT EXISTS (
                          SELECT 1 FROM screen_permissions sp
                          WHERE sp.screen_id = s.id AND sp.permission_id = p.id
                      )
                    """);
        }
    }

    /**
     * Applies the known compatibility adjustments needed to make the generated
     * baseline artifact executable on a clean database without rewriting any
     * historical migration file:
     * <ul>
     *   <li>skip the non-SQL header before {@code -- V1__};</li>
     *   <li>advance {@code permissions_id_seq} before V125 inserts without an id;</li>
     *   <li>add {@code MEDIA_ASSET} and {@code MEDIA} to the enum before V205 uses it,
     *       then normalize the V205 permission row to the current
     *       {@code PermissionDomain.MEDIA};</li>
     *   <li>move V2024_12_03_01 before V224, which drops the legacy columns it reads.</li>
     * </ul>
     */
    static String prepareBaselineSql(String baselineSql) {
        int v1Start = baselineSql.indexOf("-- V1__");
        if (v1Start < 0) {
            throw new IllegalStateException("schema_baseline.sql does not contain the -- V1__ marker");
        }
        String sql = baselineSql.substring(v1Start)
                .replace("-- V125__",
                        "SELECT setval('permissions_id_seq', (SELECT MAX(id) FROM permissions));\n-- V125__")
                .replace("-- V205__",
                        "ALTER TYPE permission_domain ADD VALUE IF NOT EXISTS 'MEDIA_ASSET';\n"
                                + "ALTER TYPE permission_domain ADD VALUE IF NOT EXISTS 'MEDIA';\n"
                                + "-- V205__");

        int v2024Start = sql.indexOf("-- V2024_12_03_01__update_invitation_model.sql");
        if (v2024Start < 0) {
            throw new IllegalStateException("schema_baseline.sql is missing the V2024_12_03_01 marker");
        }
        String v2024Section = sql.substring(v2024Start);
        sql = sql.substring(0, v2024Start);
        int v224Start = sql.indexOf("-- V224__");
        if (v224Start < 0) {
            throw new IllegalStateException("schema_baseline.sql is missing the V224 marker");
        }
        return sql.substring(0, v224Start) + v2024Section + "\n" + sql.substring(v224Start);
    }

    private static Path resolveBaselinePath() {
        for (String candidate : BASELINE_CANDIDATES) {
            Path path = Path.of(candidate);
            if (Files.isRegularFile(path)) {
                return path;
            }
        }
        throw new IllegalStateException(
                "schema_baseline.sql not found. Looked for " + String.join(", ", BASELINE_CANDIDATES)
                        + " relative to " + Path.of("").toAbsolutePath());
    }

    private static void migratePostBaseline(String jdbcUrl, String username, String password) {
        Path migrations = null;
        try {
            migrations = stagePostBaselineMigrations();
            Flyway.configure()
                    .dataSource(jdbcUrl, username, password)
                    .locations("filesystem:" + migrations)
                    .outOfOrder(true)
                    .baselineOnMigrate(true)
                    .baselineVersion(BASELINE_FLYWAY_VERSION)
                    .load()
                    .migrate();
        } catch (IOException e) {
            throw new IllegalStateException("Failed to stage post-baseline migrations", e);
        } finally {
            deleteDirectory(migrations);
        }
    }

    private static Path stagePostBaselineMigrations() throws IOException {
        Path dir = Files.createTempDirectory("schoolpoint-post-baseline-migrations");
        for (String file : POST_BASELINE_MIGRATIONS) {
            try (InputStream in = PostgresSchemaBaseline.class.getClassLoader()
                    .getResourceAsStream("db/migration/" + file)) {
                if (in == null) {
                    throw new IOException("Missing migration resource: " + file);
                }
                Files.copy(in, dir.resolve(file));
            }
        }
        return dir;
    }

    private static void deleteDirectory(Path dir) {
        if (dir == null || !Files.exists(dir)) {
            return;
        }
        try (var files = Files.list(dir)) {
            for (Path file : files.toList()) {
                Files.deleteIfExists(file);
            }
            Files.deleteIfExists(dir);
        } catch (IOException ignored) {
            // best-effort cleanup of a temporary staging directory
        }
    }

    private static String flywayVersionOf(String filename) {
        String withoutPrefix = filename.startsWith("V") ? filename.substring(1) : filename;
        int separator = withoutPrefix.indexOf("__");
        String version = separator >= 0 ? withoutPrefix.substring(0, separator) : withoutPrefix;
        return version.replace('_', '.');
    }

    private static void executeSqlScript(Connection connection, String sql) throws SQLException {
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
                executeStatement(connection, current.toString());
                current.setLength(0);
                continue;
            }
            current.append(c);
        }

        if (!current.toString().isBlank()) {
            executeStatement(connection, current.toString());
        }
    }

    private static void executeStatement(Connection connection, String sql) throws SQLException {
        if (sql.isBlank()) {
            return;
        }
        try (Statement statement = connection.createStatement()) {
            statement.execute(sql);
        }
    }
}
